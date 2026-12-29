import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In, IsNull } from 'typeorm';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { StageParticipation } from '../entities/stage-participation';
import { Participation } from '../entities/participation.entity';
import {
  DEFAULT_STAGE_CONFIG,
  DEFAULT_TIEBREAKERS,
  TERMINAL_MATCH_STATUSES,
  type GlobalStandingGroupRef,
  type GlobalStandingRowDto,
  type GlobalStandingsResponseDto,
  type ParticipantMatchHistoryItemDto,
  type ParticipantStageStatsDto,
  type ParticipantTournamentStatsDto,
  type StageConfig,
  type StageFormat,
  type StandingRowDto,
  type TiebreakerCriterion,
  type TournamentModality,
} from '../interfaces/tournament.interfaces';
import {
  formatParticipationLabel,
  formatPlayerShortName,
  getPlayerRankingInCategory,
  latestMatchStatusName,
} from '../utils/tournament-helpers.util';
import type { Match } from '../entities/match.entity';
import type { ManualTiebreakDto } from '../dto/match-result.dto';

interface MatchSummaryForStandings {
  slot1ParKey: number;
  slot2ParKey: number;
  winnerParKey: number;
  status: string;
  sets1: number;
  sets2: number;
  games1: number;
  games2: number;
}

@Injectable()
export class StandingsService {
  constructor(private readonly dataSource: DataSource) {}

  private computeMetrics(
    parKeys: number[],
    metaMap: Map<
      number,
      {
        label: string;
        seedNumber: number | null;
        rankingPosition: number | null;
        manualTiebreakRank: number | null;
        groupStageKey: number;
        groupName: string;
      }
    >,
    matches: MatchSummaryForStandings[],
    cfg: Required<StageConfig>,
  ): StandingRowDto[] {
    const map = new Map<number, StandingRowDto>();
    for (const pk of parKeys) {
      const m = metaMap.get(pk)!;
      map.set(pk, {
        participationKey: pk,
        label: m.label,
        seedNumber: m.seedNumber,
        position: 0,
        played: 0,
        won: 0,
        lost: 0,
        winPct: 0,
        walkoverWins: 0,
        walkoverLosses: 0,
        setsPlayed: 0,
        setsWon: 0,
        setsLost: 0,
        setsDiff: 0,
        setsWinPct: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        gamesLost: 0,
        gamesDiff: 0,
        gamesWinPct: 0,
        points: 0,
        rankingPosition: m.rankingPosition,
        manualTiebreakRank: m.manualTiebreakRank,
        qualified: false,
        qualifiedVia: null,
        isTied: false,
        groupStageKey: m.groupStageKey,
        groupName: m.groupName,
      });
    }

    for (const ms of matches) {
      const a = map.get(ms.slot1ParKey);
      const b = map.get(ms.slot2ParKey);
      if (!a || !b) continue;

      a.played += 1;
      b.played += 1;
      a.setsWon += ms.sets1;
      a.setsLost += ms.sets2;
      b.setsWon += ms.sets2;
      b.setsLost += ms.sets1;
      a.gamesWon += ms.games1;
      a.gamesLost += ms.games2;
      b.gamesWon += ms.games2;
      b.gamesLost += ms.games1;

      const isWo = ms.status === 'WALKOVER';
      if (ms.winnerParKey === ms.slot1ParKey) {
        a.won += 1;
        b.lost += 1;
        if (isWo) {
          a.walkoverWins += 1;
          b.walkoverLosses += 1;
          a.points += cfg.pointsWalkoverWin;
          b.points += cfg.pointsWalkoverLoss;
        } else {
          a.points += cfg.pointsWin;
          b.points += cfg.pointsLoss;
        }
      } else {
        b.won += 1;
        a.lost += 1;
        if (isWo) {
          b.walkoverWins += 1;
          a.walkoverLosses += 1;
          b.points += cfg.pointsWalkoverWin;
          a.points += cfg.pointsWalkoverLoss;
        } else {
          b.points += cfg.pointsWin;
          a.points += cfg.pointsLoss;
        }
      }
    }

    const rows = [...map.values()].map((r) => {
      const setsPlayed = r.setsWon + r.setsLost;
      const gamesPlayed = r.gamesWon + r.gamesLost;
      return {
        ...r,
        winPct: this.pct1(r.won, r.played),
        setsPlayed,
        setsDiff: r.setsWon - r.setsLost,
        setsWinPct: this.pct1(r.setsWon, setsPlayed),
        gamesPlayed,
        gamesDiff: r.gamesWon - r.gamesLost,
        gamesWinPct: this.pct1(r.gamesWon, gamesPlayed),
      };
    });

    return rows;
  }

  private pct1(won: number, total: number): number {
    if (total <= 0) return 0;
    return Math.round((won / total) * 1000) / 10;
  }

  private perMatchMetric(value: number, played: number): number {
    if (played <= 0) return 0;
    return Math.round((value / played) * 1_000_000) / 1_000_000;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private metricValue(
    row: StandingRowDto,
    criterion: TiebreakerCriterion,
    normalizeByPlayed = false,
  ): number {
    const val = (raw: number) =>
      normalizeByPlayed ? this.perMatchMetric(raw, row.played) : raw;
    switch (criterion) {
      case 'POINTS':
        return val(row.points);
      case 'WINS':
        return val(row.won);
      case 'SETS_DIFF':
        return val(row.setsDiff);
      case 'GAMES_DIFF':
        return val(row.gamesDiff);
      case 'SETS_WON':
        return val(row.setsWon);
      case 'GAMES_WON':
        return val(row.gamesWon);
      case 'RANKING':
        return row.rankingPosition != null ? -row.rankingPosition : -999999;
      case 'MANUAL':
        return row.manualTiebreakRank != null ? -row.manualTiebreakRank : -999999;
      default:
        return 0;
    }
  }

  private hasCompletePairwiseH2H(
    subset: StandingRowDto[],
    h2hMatches: MatchSummaryForStandings[],
  ): boolean {
    if (subset.length <= 1) return false;
    const firstGroup = subset[0].groupStageKey;
    if (subset.every((r) => r.groupStageKey === firstGroup)) {
      return true;
    }
    const pairs = new Set<string>();
    for (const m of h2hMatches) {
      const a = Math.min(m.slot1ParKey, m.slot2ParKey);
      const b = Math.max(m.slot1ParKey, m.slot2ParKey);
      pairs.add(`${a}:${b}`);
    }
    for (let i = 0; i < subset.length; i += 1) {
      for (let j = i + 1; j < subset.length; j += 1) {
        const a = Math.min(subset[i].participationKey, subset[j].participationKey);
        const b = Math.max(subset[i].participationKey, subset[j].participationKey);
        if (!pairs.has(`${a}:${b}`)) return false;
      }
    }
    return true;
  }

  /**
   * Public pure sorting method so unit tests can verify dynamic tiebreaker ordering directly.
   */
  rankRows(
    rows: StandingRowDto[],
    matches: MatchSummaryForStandings[],
    cfg: Required<StageConfig>,
    options?: { normalizeByPlayed?: boolean; strictCrossGroupH2H?: boolean },
  ): StandingRowDto[] {
    const normalizeByPlayed = Boolean(options?.normalizeByPlayed);
    const strictCrossGroupH2H = Boolean(options?.strictCrossGroupH2H);
    const tiebreakers =
      cfg.tiebreakers && cfg.tiebreakers.length > 0
        ? cfg.tiebreakers
        : DEFAULT_TIEBREAKERS;

    const resolveGroup = (
      subset: StandingRowDto[],
      criterionIdx: number,
      allowH2H: boolean,
    ): StandingRowDto[] => {
      if (subset.length <= 1) return subset;
      if (criterionIdx >= tiebreakers.length) {
        return subset.map((r) => ({ ...r, isTied: subset.length > 1 }));
      }

      const criterion = tiebreakers[criterionIdx];

      if (criterion === 'HEAD_TO_HEAD') {
        if (!allowH2H) {
          return resolveGroup(subset, criterionIdx + 1, false);
        }
        const subsetIds = new Set(subset.map((r) => r.participationKey));
        const h2hMatches = matches.filter(
          (m) => subsetIds.has(m.slot1ParKey) && subsetIds.has(m.slot2ParKey),
        );
        if (h2hMatches.length === 0) {
          return resolveGroup(subset, criterionIdx + 1, true);
        }

        // Direct 2-way tiebreaker
        if (subset.length === 2) {
          const wins = new Map<number, number>();
          subset.forEach((r) => wins.set(r.participationKey, 0));
          for (const hm of h2hMatches) {
            wins.set(hm.winnerParKey, (wins.get(hm.winnerParKey) ?? 0) + 1);
          }
          const w0 = wins.get(subset[0].participationKey) ?? 0;
          const w1 = wins.get(subset[1].participationKey) ?? 0;
          if (w0 !== w1) {
            return w0 > w1 ? [subset[0], subset[1]] : [subset[1], subset[0]];
          }
          return resolveGroup(subset, criterionIdx + 1, true);
        }

        if (strictCrossGroupH2H && !this.hasCompletePairwiseH2H(subset, h2hMatches)) {
          return resolveGroup(subset, criterionIdx + 1, allowH2H);
        }

        // 3+ mini-table on H2H matches (points -> setsDiff -> gamesDiff -> continue main criteria)
        const miniMeta = new Map(
          subset.map((r) => [
            r.participationKey,
            {
              label: r.label,
              seedNumber: r.seedNumber,
              rankingPosition: r.rankingPosition,
              manualTiebreakRank: r.manualTiebreakRank,
              groupStageKey: r.groupStageKey,
              groupName: r.groupName,
            },
          ]),
        );
        const miniRows = this.computeMetrics(
          subset.map((r) => r.participationKey),
          miniMeta,
          h2hMatches,
          cfg,
        );
        const miniScore = new Map(
          miniRows.map((mr) => [
            mr.participationKey,
            mr.points * 10000 + mr.setsDiff * 100 + mr.gamesDiff,
          ]),
        );

        const buckets = new Map<number, StandingRowDto[]>();
        for (const r of subset) {
          const key = miniScore.get(r.participationKey) ?? 0;
          const list = buckets.get(key) ?? [];
          list.push(r);
          buckets.set(key, list);
        }
        const sortedKeys = [...buckets.keys()].sort((a, b) => b - a);
        const result: StandingRowDto[] = [];
        for (const k of sortedKeys) {
          const bucket = buckets.get(k)!;
          if (bucket.length === 1) result.push(bucket[0]);
          else result.push(...resolveGroup(bucket, criterionIdx + 1, false));
        }
        return result;
      }

      const buckets = new Map<number, StandingRowDto[]>();
      for (const r of subset) {
        const val = this.metricValue(r, criterion, normalizeByPlayed);
        const list = buckets.get(val) ?? [];
        list.push(r);
        buckets.set(val, list);
      }

      const sortedKeys = [...buckets.keys()].sort((a, b) => b - a);
      const result: StandingRowDto[] = [];
      for (const k of sortedKeys) {
        const bucket = buckets.get(k)!;
        if (bucket.length === 1) {
          result.push(bucket[0]);
        } else {
          result.push(...resolveGroup(bucket, criterionIdx + 1, allowH2H));
        }
      }
      return result;
    };

    const ordered = resolveGroup(rows, 0, true);
    return ordered.map((row, idx) => ({
      ...row,
      position: idx + 1,
    }));
  }

  private extractMatchSummaries(
    matches: Match[],
    entityToParKey: Map<string, number>,
  ): MatchSummaryForStandings[] {
    const out: MatchSummaryForStandings[] = [];
    for (const m of matches) {
      const status = latestMatchStatusName(m.recordStatusMatches);
      if (!TERMINAL_MATCH_STATUSES.has(status) || status === 'BYE') continue;
      if (m.winnerParticipationKey == null) continue;

      const pm1 = (m.playerMatches ?? []).find((pm) => pm.slotNumber === 1);
      const pm2 = (m.playerMatches ?? []).find((pm) => pm.slotNumber === 2);
      if (!pm1 || !pm2) continue;

      const k1 = pm1.player_profileKey != null ? `P-${pm1.player_profileKey}` : `D-${pm1.double_doubleKey}`;
      const k2 = pm2.player_profileKey != null ? `P-${pm2.player_profileKey}` : `D-${pm2.double_doubleKey}`;
      const par1 = entityToParKey.get(k1);
      const par2 = entityToParKey.get(k2);
      if (par1 == null || par2 == null) continue;

      let sets1 = 0;
      let sets2 = 0;
      let games1 = 0;
      let games2 = 0;
      for (const st of m.sets ?? []) {
        games1 += st.gamesPlayerOne;
        games2 += st.gamesPlayerTwo;
        if (st.gamesPlayerOne > st.gamesPlayerTwo) sets1 += 1;
        else if (st.gamesPlayerTwo > st.gamesPlayerOne) sets2 += 1;
        else if (st.tieBreak || st.superTieBreak) {
          if ((st.tiePlayerOne ?? 0) > (st.tiePlayerTwo ?? 0)) sets1 += 1;
          else if ((st.tiePlayerTwo ?? 0) > (st.tiePlayerOne ?? 0)) sets2 += 1;
        }
      }

      out.push({
        slot1ParKey: par1,
        slot2ParKey: par2,
        winnerParKey: m.winnerParticipationKey,
        status,
        sets1,
        sets2,
        games1,
        games2,
      });
    }
    return out;
  }

  private async loadParticipationsMaps(tourKey: number) {
    const participations = await this.dataSource.manager.find(Participation, {
      where: { tournament_tourKey: tourKey },
      relations: {
        player: { playerTennisCategories: true, identityDocument: true },
        double: {
          playerDoubles: {
            player: { playerTennisCategories: true, identityDocument: true },
          },
        },
      },
    });
    const parMap = new Map<number, Participation>();
    const entityToParKey = new Map<string, number>();
    for (const p of participations) {
      parMap.set(p.partKey, p);
      const ek = p.player_profileKey != null ? `P-${p.player_profileKey}` : `D-${p.double_doubleKey}`;
      entityToParKey.set(ek, p.partKey);
    }
    return { parMap, entityToParKey };
  }

  private computeStageStandingsInternal(
    tournament: Tournament,
    stage: TournamentStage,
    parMap: Map<number, Participation>,
    entityToParKey: Map<string, number>,
  ) {
    const cfg: Required<StageConfig> = {
      ...DEFAULT_STAGE_CONFIG,
      ...(stage.stageConfig ?? {}),
    };

    const computeRanking = (p?: Participation): number | null => {
      if (!p) return null;
      if (p.player) return getPlayerRankingInCategory(p.player, tournament.tennisCategory_catKey);
      if (cfg.doublesSeedingMode === 'MANUAL') return null;
      const ranks = (p.double?.playerDoubles ?? [])
        .map((pd) => getPlayerRankingInCategory(pd.player, tournament.tennisCategory_catKey))
        .filter((r): r is number => r != null);
      if (ranks.length === 0) return null;
      return cfg.doublesSeedingMode === 'SUM'
        ? ranks.reduce((a, b) => a + b, 0)
        : ranks.reduce((a, b) => a + b, 0) / ranks.length;
    };

    const targetGroups =
      (stage.SubStages ?? []).length > 0
        ? [...stage.SubStages!].sort(
            (a, b) => a.stageOrder - b.stageOrder || a.tournamentStageKey - b.tournamentStageKey,
          )
        : [stage];

    const allMatchSummaries: MatchSummaryForStandings[] = [];

    const groups = targetGroups.map((group) => {
      const sps = group.StageParticipations ?? [];
      const metaMap = new Map(
        sps.map((sp) => {
          const p = parMap.get(sp.Participation_parKey);
          return [
            sp.Participation_parKey,
            {
              label: formatParticipationLabel(p),
              seedNumber: sp.seedNumber,
              rankingPosition: computeRanking(p),
              manualTiebreakRank: sp.manualTiebreakRank,
              groupStageKey: group.tournamentStageKey,
              groupName: group.stageName,
            },
          ];
        }),
      );
      const matchSummaries = this.extractMatchSummaries(group.matches ?? [], entityToParKey);
      allMatchSummaries.push(...matchSummaries);
      const rawRows = this.computeMetrics(
        sps.map((sp) => sp.Participation_parKey),
        metaMap,
        matchSummaries,
        cfg,
      );
      const ranked = this.rankRows(rawRows, matchSummaries, cfg).map((row) => ({
        ...row,
        qualified: row.position <= cfg.advanceCount,
        qualifiedVia: (row.position <= cfg.advanceCount ? 'GROUP' : null) as
          | 'GROUP'
          | 'BEST_RUNNER_UP'
          | null,
      }));

      return {
        groupStageKey: group.tournamentStageKey,
        groupName: group.stageName,
        rows: ranked,
        matchSummaries,
      };
    });

    // Optional cross-group Best Runners-Up (next position after advanceCount)
    let bestRunnersUp: StandingRowDto[] = [];
    if (cfg.bestRunnersUpCount > 0 && groups.length > 1) {
      const candidatePos = cfg.advanceCount + 1;
      const candidates: StandingRowDto[] = [];
      for (const g of groups) {
        const candidate = g.rows.find((r) => r.position === candidatePos);
        if (candidate) candidates.push(candidate);
      }

      candidates.sort((a, b) => {
        const ppgA = a.played > 0 ? a.points / a.played : 0;
        const ppgB = b.played > 0 ? b.points / b.played : 0;
        if (ppgB !== ppgA) return ppgB - ppgA;
        const sdA = a.played > 0 ? a.setsDiff / a.played : 0;
        const sdB = b.played > 0 ? b.setsDiff / b.played : 0;
        if (sdB !== sdA) return sdB - sdA;
        const gdA = a.played > 0 ? a.gamesDiff / a.played : 0;
        const gdB = b.played > 0 ? b.gamesDiff / b.played : 0;
        if (gdB !== gdA) return gdB - gdA;
        return (a.rankingPosition ?? 999999) - (b.rankingPosition ?? 999999);
      });

      bestRunnersUp = candidates.slice(0, cfg.bestRunnersUpCount).map((c) => {
        c.qualified = true;
        c.qualifiedVia = 'BEST_RUNNER_UP';
        return { ...c };
      });
    }

    return { cfg, groups, bestRunnersUp, allMatchSummaries };
  }

  async getStageStandings(tourKey: number, stageKey: number) {
    const tournament = await this.dataSource.manager.findOne(Tournament, {
      where: { tourKey },
    });
    if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

    const stage = await this.dataSource.manager.findOne(TournamentStage, {
      where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
      relations: {
        SubStages: {
          StageParticipations: true,
          matches: {
            sets: true,
            playerMatches: true,
            recordStatusMatches: { matchStatus: true },
          },
        },
        StageParticipations: true,
        matches: {
          sets: true,
          playerMatches: true,
          recordStatusMatches: { matchStatus: true },
        },
      },
    });
    if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

    const { parMap, entityToParKey } = await this.loadParticipationsMaps(tourKey);
    const { cfg, groups, bestRunnersUp } = this.computeStageStandingsInternal(
      tournament,
      stage,
      parMap,
      entityToParKey,
    );

    return {
      stageKey: stage.tournamentStageKey,
      stageName: stage.stageName,
      appliedTiebreakers: cfg.tiebreakers,
      advanceCount: cfg.advanceCount,
      bestRunnersUpCount: cfg.bestRunnersUpCount,
      groups: groups.map(({ groupStageKey, groupName, rows }) => ({
        groupStageKey,
        groupName,
        rows,
      })),
      bestRunnersUp,
    };
  }

  async getGlobalStandings(
    tourKey: number,
    options?: { stageKey?: number; normalizeByPlayed?: boolean },
  ): Promise<GlobalStandingsResponseDto> {
    const tournament = await this.dataSource.manager.findOne(Tournament, {
      where: { tourKey },
    });
    if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

    const normalizeByPlayed = Boolean(options?.normalizeByPlayed);
    const allRootStages = await this.dataSource.manager.find(TournamentStage, {
      where: {
        tournament_tourKey: tourKey,
        tournamentStage_tournamentStageKey: IsNull(),
      },
      order: { stageOrder: 'ASC', tournamentStageKey: 'ASC' },
    });

    const availableStages = allRootStages
      .filter((s) => s.format === 'ROUND_ROBIN' || s.format === 'SWISS')
      .map((s) => ({
        stageKey: s.tournamentStageKey,
        stageName: s.stageName,
        format: s.format as 'ROUND_ROBIN' | 'SWISS',
      }));

    let scope: 'ALL_GROUP_STAGES' | 'SINGLE_STAGE' = 'ALL_GROUP_STAGES';
    let targetStageKeys = availableStages.map((s) => s.stageKey);

    if (options?.stageKey != null) {
      const requested = await this.dataSource.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: options.stageKey, tournament_tourKey: tourKey },
      });
      if (!requested) {
        throw new NotFoundException(`Fase #${options.stageKey} no encontrada en el torneo #${tourKey}`);
      }
      if (
        requested.tournamentStage_tournamentStageKey != null ||
        (requested.format !== 'ROUND_ROBIN' && requested.format !== 'SWISS')
      ) {
        throw new BadRequestException(
          'La Tabla General solo admite fases raíz de formato Grupos (Round-Robin) o Sistema Suizo.',
        );
      }
      scope = 'SINGLE_STAGE';
      targetStageKeys = [requested.tournamentStageKey];
    }

    if (targetStageKeys.length === 0) {
      return {
        tourKey: tournament.tourKey,
        tourName: tournament.tourName,
        modality: tournament.modality as TournamentModality,
        scope,
        stageKeys: [],
        availableStages,
        referenceStageKey: null,
        referenceStageName: null,
        normalizeByPlayed,
        appliedTiebreakers: [...DEFAULT_TIEBREAKERS],
        appliedPoints: {
          pointsWin: DEFAULT_STAGE_CONFIG.pointsWin,
          pointsLoss: DEFAULT_STAGE_CONFIG.pointsLoss,
          pointsWalkoverWin: DEFAULT_STAGE_CONFIG.pointsWalkoverWin,
          pointsWalkoverLoss: DEFAULT_STAGE_CONFIG.pointsWalkoverLoss,
        },
        rows: [],
      };
    }

    const stages = await this.dataSource.manager.find(TournamentStage, {
      where: {
        tournamentStageKey: In(targetStageKeys),
        tournament_tourKey: tourKey,
      },
      relations: {
        SubStages: {
          StageParticipations: true,
          matches: {
            sets: true,
            playerMatches: true,
            recordStatusMatches: { matchStatus: true },
          },
        },
        StageParticipations: true,
        matches: {
          sets: true,
          playerMatches: true,
          recordStatusMatches: { matchStatus: true },
        },
      },
      order: { stageOrder: 'ASC', tournamentStageKey: 'ASC' },
    });

    const { parMap, entityToParKey } = await this.loadParticipationsMaps(tourKey);
    const referenceStage = stages[0];
    const referenceCfg: Required<StageConfig> = {
      ...DEFAULT_STAGE_CONFIG,
      ...(referenceStage.stageConfig ?? {}),
    };

    const aggregatedMap = new Map<
      number,
      StandingRowDto & {
        groupPosition: number;
        stageKey: number;
        stageName: string;
        groupsSummary: GlobalStandingGroupRef[];
      }
    >();
    const allMatchSummaries: MatchSummaryForStandings[] = [];

    for (const stage of stages) {
      const { groups, allMatchSummaries: stageMatches } = this.computeStageStandingsInternal(
        tournament,
        stage,
        parMap,
        entityToParKey,
      );
      allMatchSummaries.push(...stageMatches);

      for (const group of groups) {
        const groupMatchSummaries = group.matchSummaries;
        const recomputedForRef =
          stages.length > 1
            ? this.computeMetrics(
                group.rows.map((r) => r.participationKey),
                new Map(
                  group.rows.map((r) => [
                    r.participationKey,
                    {
                      label: r.label,
                      seedNumber: r.seedNumber,
                      rankingPosition: r.rankingPosition,
                      manualTiebreakRank: r.manualTiebreakRank,
                      groupStageKey: r.groupStageKey,
                      groupName: r.groupName,
                    },
                  ]),
                ),
                groupMatchSummaries,
                referenceCfg,
              )
            : null;
        const refPointsByPar = new Map(
          (recomputedForRef ?? []).map((mr) => [mr.participationKey, mr.points]),
        );

        for (const r of group.rows) {
          const refPoints = refPointsByPar.get(r.participationKey) ?? r.points;
          const groupRef: GlobalStandingGroupRef = {
            stageKey: stage.tournamentStageKey,
            stageName: stage.stageName,
            groupStageKey: group.groupStageKey,
            groupName: group.groupName,
            groupPosition: r.position,
          };

          const existing = aggregatedMap.get(r.participationKey);
          if (!existing) {
            aggregatedMap.set(r.participationKey, {
              ...r,
              points: refPoints,
              isTied: false,
              groupPosition: r.position,
              stageKey: stage.tournamentStageKey,
              stageName: stage.stageName,
              groupsSummary: [groupRef],
            });
          } else {
            existing.played += r.played;
            existing.won += r.won;
            existing.lost += r.lost;
            existing.winPct = this.pct1(existing.won, existing.played);
            existing.walkoverWins += r.walkoverWins;
            existing.walkoverLosses += r.walkoverLosses;
            existing.setsWon += r.setsWon;
            existing.setsLost += r.setsLost;
            existing.setsPlayed = existing.setsWon + existing.setsLost;
            existing.setsDiff = existing.setsWon - existing.setsLost;
            existing.setsWinPct = this.pct1(existing.setsWon, existing.setsPlayed);
            existing.gamesWon += r.gamesWon;
            existing.gamesLost += r.gamesLost;
            existing.gamesPlayed = existing.gamesWon + existing.gamesLost;
            existing.gamesDiff = existing.gamesWon - existing.gamesLost;
            existing.gamesWinPct = this.pct1(existing.gamesWon, existing.gamesPlayed);
            existing.points += refPoints;
            existing.rankingPosition = existing.rankingPosition ?? r.rankingPosition;
            existing.seedNumber = existing.seedNumber ?? r.seedNumber;
            if (stage.tournamentStageKey === referenceStage.tournamentStageKey) {
              existing.manualTiebreakRank = r.manualTiebreakRank ?? existing.manualTiebreakRank;
            } else if (existing.manualTiebreakRank == null && r.manualTiebreakRank != null) {
              existing.manualTiebreakRank = r.manualTiebreakRank;
            }
            existing.qualified = r.qualified;
            existing.qualifiedVia = r.qualifiedVia ?? null;
            existing.groupStageKey = group.groupStageKey;
            existing.groupName = group.groupName;
            existing.groupPosition = r.position;
            existing.stageKey = stage.tournamentStageKey;
            existing.stageName = stage.stageName;
            existing.groupsSummary.push(groupRef);
          }
        }
      }
    }

    const aggregatedList = [...aggregatedMap.values()];
    const ranked = this.rankRows(aggregatedList, allMatchSummaries, referenceCfg, {
      normalizeByPlayed,
      strictCrossGroupH2H: true,
    });

    const rows: GlobalStandingRowDto[] = ranked.map((r) => {
      const meta = aggregatedMap.get(r.participationKey)!;
      return {
        ...r,
        groupPosition: meta.groupPosition,
        stageKey: meta.stageKey,
        stageName: meta.stageName,
        groupsSummary: meta.groupsSummary,
        pointsPerMatch: r.played > 0 ? this.round2(r.points / r.played) : 0,
        setsDiffPerMatch: r.played > 0 ? this.round2(r.setsDiff / r.played) : 0,
        gamesDiffPerMatch: r.played > 0 ? this.round2(r.gamesDiff / r.played) : 0,
      };
    });

    return {
      tourKey: tournament.tourKey,
      tourName: tournament.tourName,
      modality: tournament.modality as TournamentModality,
      scope,
      stageKeys: stages.map((s) => s.tournamentStageKey),
      availableStages,
      referenceStageKey: referenceStage.tournamentStageKey,
      referenceStageName: referenceStage.stageName,
      normalizeByPlayed,
      appliedTiebreakers: referenceCfg.tiebreakers,
      appliedPoints: {
        pointsWin: referenceCfg.pointsWin,
        pointsLoss: referenceCfg.pointsLoss,
        pointsWalkoverWin: referenceCfg.pointsWalkoverWin,
        pointsWalkoverLoss: referenceCfg.pointsWalkoverLoss,
      },
      rows,
    };
  }

  async setManualTiebreak(tourKey: number, stageKey: number, dto: ManualTiebreakDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
        relations: { SubStages: true },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      const scopeIds = [stageKey, ...(stage.SubStages ?? []).map((s) => s.tournamentStageKey)];

      for (const item of dto.rankings) {
        const sp = await queryRunner.manager.findOne(StageParticipation, {
          where: {
            Participation_parKey: item.participationKey,
            TournamentStage_tournamentStageKey: In(scopeIds),
          },
        });
        if (!sp) {
          throw new BadRequestException(
            `La inscripción #${item.participationKey} no pertenece a la fase #${stageKey}.`,
          );
        }
        sp.manualTiebreakRank = item.rank;
        await queryRunner.manager.save(StageParticipation, sp);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      throw error;
    } finally {
      await queryRunner.release();
    }

    return await this.getStageStandings(tourKey, stageKey);
  }

  async getParticipantTournamentStats(
    tourKey: number,
    parKey: number,
  ): Promise<ParticipantTournamentStatsDto> {
    const tournament = await this.dataSource.manager.findOne(Tournament, {
      where: { tourKey },
      relations: { tennisCategory: true },
    });
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const { parMap, entityToParKey } = await this.loadParticipationsMaps(tourKey);
    const participation = parMap.get(parKey);
    if (!participation) {
      throw new NotFoundException(
        `Inscripción #${parKey} no encontrada en el torneo #${tourKey}`,
      );
    }

    const allStages = await this.dataSource.manager.find(TournamentStage, {
      where: { tournament_tourKey: tourKey },
      relations: {
        matches: {
          sets: true,
          playerMatches: true,
          recordStatusMatches: { matchStatus: true },
        },
      },
      order: { stageOrder: 'ASC', tournamentStageKey: 'ASC' },
    });

    const stageById = new Map(allStages.map((s) => [s.tournamentStageKey, s]));
    const totals = {
      played: 0,
      won: 0,
      lost: 0,
      walkoverWins: 0,
      walkoverLosses: 0,
      retiredWins: 0,
      retiredLosses: 0,
      byes: 0,
      pending: 0,
      setsWon: 0,
      setsLost: 0,
      tiebreaksWon: 0,
      tiebreaksLost: 0,
      superTiebreaksWon: 0,
      superTiebreaksLost: 0,
      gamesWon: 0,
      gamesLost: 0,
    };

    const stageStatsMap = new Map<
      number,
      {
        stageKey: number;
        stageName: string;
        format: StageFormat;
        played: number;
        won: number;
        lost: number;
        setsWon: number;
        setsLost: number;
        gamesWon: number;
        gamesLost: number;
      }
    >();
    const matchHistory: ParticipantMatchHistoryItemDto[] = [];

    const getEntityParKey = (pm?: { player_profileKey: number | null; double_doubleKey: number | null }) => {
      if (!pm) return null;
      const ek =
        pm.player_profileKey != null
          ? `P-${pm.player_profileKey}`
          : `D-${pm.double_doubleKey}`;
      return entityToParKey.get(ek) ?? null;
    };

    for (const stage of allStages) {
      const parentStage =
        stage.tournamentStage_tournamentStageKey != null
          ? stageById.get(stage.tournamentStage_tournamentStageKey) ?? null
          : null;
      const rootStage = parentStage ?? stage;

      const sortedMatches = [...(stage.matches ?? [])].sort(
        (a, b) =>
          a.roundNumber - b.roundNumber ||
          a.matchOrder - b.matchOrder ||
          a.matchKey - b.matchKey,
      );

      for (const m of sortedMatches) {
        const pm1 = (m.playerMatches ?? []).find((x) => x.slotNumber === 1);
        const pm2 = (m.playerMatches ?? []).find((x) => x.slotNumber === 2);
        const p1 = getEntityParKey(pm1);
        const p2 = getEntityParKey(pm2);

        if (p1 !== parKey && p2 !== parKey) continue;

        const isSlot1 = p1 === parKey;
        const opponentParKey = isSlot1 ? p2 : p1;
        const opponentPar =
          opponentParKey != null ? parMap.get(opponentParKey) : undefined;
        const status = latestMatchStatusName(m.recordStatusMatches);
        const isBye = Boolean(m.isBye) || status === 'BYE';
        const isWalkover = Boolean(m.isWalkover) || status === 'WALKOVER';
        const isRetired = Boolean(m.isRetired) || status === 'RETIRED';
        const isTerminal = TERMINAL_MATCH_STATUSES.has(status) && !isBye;

        const sortedSets = [...(m.sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
        let setsFor = 0;
        let setsAgainst = 0;
        let gamesFor = 0;
        let gamesAgainst = 0;
        const formattedSets: string[] = [];

        for (const st of sortedSets) {
          const gFor = isSlot1 ? st.gamesPlayerOne : st.gamesPlayerTwo;
          const gAg = isSlot1 ? st.gamesPlayerTwo : st.gamesPlayerOne;
          gamesFor += gFor;
          gamesAgainst += gAg;

          const tFor = isSlot1 ? st.tiePlayerOne : st.tiePlayerTwo;
          const tAg = isSlot1 ? st.tiePlayerTwo : st.tiePlayerOne;

          if (st.superTieBreak) {
            if (gFor > gAg || (gFor === gAg && (tFor ?? 0) > (tAg ?? 0))) {
              setsFor += 1;
              totals.superTiebreaksWon += 1;
            } else if (gAg > gFor || (gFor === gAg && (tAg ?? 0) > (tFor ?? 0))) {
              setsAgainst += 1;
              totals.superTiebreaksLost += 1;
            }
            formattedSets.push(`[${gFor}-${gAg}]`);
          } else {
            if (gFor > gAg) {
              setsFor += 1;
              if (st.tieBreak) totals.tiebreaksWon += 1;
            } else if (gAg > gFor) {
              setsAgainst += 1;
              if (st.tieBreak) totals.tiebreaksLost += 1;
            } else if (st.tieBreak) {
              if ((tFor ?? 0) > (tAg ?? 0)) {
                setsFor += 1;
                totals.tiebreaksWon += 1;
              } else if ((tAg ?? 0) > (tFor ?? 0)) {
                setsAgainst += 1;
                totals.tiebreaksLost += 1;
              }
            }
            if (st.tieBreak && tFor != null && tAg != null) {
              formattedSets.push(`${gFor}-${gAg}(${Math.min(tFor, tAg)})`);
            } else {
              formattedSets.push(`${gFor}-${gAg}`);
            }
          }
        }

        let outcome: 'WIN' | 'LOSS' | 'BYE' | 'PENDING' = 'PENDING';
        if (isBye) {
          outcome = 'BYE';
          totals.byes += 1;
        } else if (isTerminal && m.winnerParticipationKey != null) {
          totals.played += 1;
          totals.setsWon += setsFor;
          totals.setsLost += setsAgainst;
          totals.gamesWon += gamesFor;
          totals.gamesLost += gamesAgainst;

          const didWin = m.winnerParticipationKey === parKey;
          outcome = didWin ? 'WIN' : 'LOSS';
          if (didWin) {
            totals.won += 1;
            if (isWalkover) totals.walkoverWins += 1;
            if (isRetired) totals.retiredWins += 1;
          } else {
            totals.lost += 1;
            if (isWalkover) totals.walkoverLosses += 1;
            if (isRetired) totals.retiredLosses += 1;
          }

          let bucket = stageStatsMap.get(rootStage.tournamentStageKey);
          if (!bucket) {
            bucket = {
              stageKey: rootStage.tournamentStageKey,
              stageName: rootStage.stageName,
              format: rootStage.format as StageFormat,
              played: 0,
              won: 0,
              lost: 0,
              setsWon: 0,
              setsLost: 0,
              gamesWon: 0,
              gamesLost: 0,
            };
            stageStatsMap.set(rootStage.tournamentStageKey, bucket);
          }
          bucket.played += 1;
          if (didWin) bucket.won += 1;
          else bucket.lost += 1;
          bucket.setsWon += setsFor;
          bucket.setsLost += setsAgainst;
          bucket.gamesWon += gamesFor;
          bucket.gamesLost += gamesAgainst;
        } else {
          totals.pending += 1;
        }

        const scoreFormatted =
          formattedSets.length > 0
            ? formattedSets.join(' ')
            : isBye
              ? 'BYE'
              : isWalkover
                ? 'WO'
                : isRetired
                  ? 'RET'
                  : 'Pendiente';

        matchHistory.push({
          matchKey: m.matchKey,
          stageKey: stage.tournamentStageKey,
          stageName: stage.stageName,
          parentStageName: parentStage?.stageName ?? null,
          roundNumber: m.roundNumber,
          matchOrder: m.matchOrder,
          opponentParticipationKey: opponentParKey,
          opponentLabel: isBye
            ? 'BYE'
            : opponentPar
              ? formatParticipationLabel(opponentPar)
              : 'Por definir',
          status,
          outcome,
          scoreFormatted,
          setsFor,
          setsAgainst,
          gamesFor,
          gamesAgainst,
          isWalkover,
          isRetired,
          isBye,
        });
      }
    }

    const playerEntities = participation.player
      ? [participation.player]
      : (participation.double?.playerDoubles ?? [])
          .map((pd) => pd.player)
          .filter((pl): pl is NonNullable<typeof pl> => Boolean(pl));

    const setsPlayed = totals.setsWon + totals.setsLost;
    const gamesPlayed = totals.gamesWon + totals.gamesLost;

    const stages: ParticipantStageStatsDto[] = [...stageStatsMap.values()].map(
      (s) => {
        const sp = s.setsWon + s.setsLost;
        const gp = s.gamesWon + s.gamesLost;
        return {
          ...s,
          winPct: this.pct1(s.won, s.played),
          setsPlayed: sp,
          setsDiff: s.setsWon - s.setsLost,
          setsWinPct: this.pct1(s.setsWon, sp),
          gamesPlayed: gp,
          gamesDiff: s.gamesWon - s.gamesLost,
          gamesWinPct: this.pct1(s.gamesWon, gp),
        };
      },
    );

    return {
      tourKey: tournament.tourKey,
      tourName: tournament.tourName,
      modality: tournament.modality as TournamentModality,
      categoryName: tournament.tennisCategory?.categoryName ?? null,
      participationKey: participation.partKey,
      label: formatParticipationLabel(participation),
      players: playerEntities.map((pl) => ({
        profileKey: pl.profileKey,
        fullName: formatPlayerShortName(pl),
        docNumber: pl.identityDocument?.docNumber ?? null,
        rankingPosition: getPlayerRankingInCategory(
          pl,
          tournament.tennisCategory_catKey,
        ),
      })),
      totals: {
        ...totals,
        winPct: this.pct1(totals.won, totals.played),
        setsPlayed,
        setsDiff: totals.setsWon - totals.setsLost,
        setsWinPct: this.pct1(totals.setsWon, setsPlayed),
        gamesPlayed,
        gamesDiff: totals.gamesWon - totals.gamesLost,
        gamesWinPct: this.pct1(totals.gamesWon, gamesPlayed),
        avgGamesWonPerMatch:
          totals.played > 0 ? this.round2(totals.gamesWon / totals.played) : 0,
        avgGamesLostPerMatch:
          totals.played > 0 ? this.round2(totals.gamesLost / totals.played) : 0,
      },
      stages,
      matches: matchHistory,
    };
  }
}
