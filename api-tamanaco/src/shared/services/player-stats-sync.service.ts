import { Injectable } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { Stats } from '../entities/stats.entity';
import { PlayerDouble } from '../../players/entities/player-double.entity';
import { Match } from '../../tournaments/entities/match.entity';
import { PlayerMatch } from '../../tournaments/entities/player-match.entity';
import { TERMINAL_MATCH_STATUSES } from '../../tournaments/interfaces/tournament.interfaces';
import { latestMatchStatusName } from '../../tournaments/utils/tournament-helpers.util';

export interface ComputedPlayerStats {
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  averageMatchesWon: number;
  setsWon: number;
  setsLost: number;
  averageSetsWon: number;
  gamesWon: number;
  gamesLost: number;
  averageGamesWon: number;
  currentWinStreak: number;
  bestWinStreak: number;
}

export function emptyComputedPlayerStats(): ComputedPlayerStats {
  return {
    matchesPlayed: 0,
    matchesWon: 0,
    matchesLost: 0,
    averageMatchesWon: 0,
    setsWon: 0,
    setsLost: 0,
    averageSetsWon: 0,
    gamesWon: 0,
    gamesLost: 0,
    averageGamesWon: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
  };
}

function roundPct(won: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((won / total) * 10000) / 100;
}

@Injectable()
export class PlayerStatsSyncService {
  async extractMatchPlayerKeys(
    manager: EntityManager,
    matchKeys: number[],
  ): Promise<number[]> {
    const uniqueMatchKeys = Array.from(
      new Set(matchKeys.filter((k) => Number.isInteger(k) && k > 0)),
    );
    if (uniqueMatchKeys.length === 0) return [];

    const pms = await manager.find(PlayerMatch, {
      where: { match_matchKey: In(uniqueMatchKeys) },
      select: {
        playerMatchKey: true,
        player_profileKey: true,
        double_doubleKey: true,
      },
    });

    const playerKeys = new Set<number>();
    const doubleKeys = new Set<number>();
    for (const pm of pms ?? []) {
      if (pm.player_profileKey != null && pm.player_profileKey > 0) {
        playerKeys.add(pm.player_profileKey);
      }
      if (pm.double_doubleKey != null && pm.double_doubleKey > 0) {
        doubleKeys.add(pm.double_doubleKey);
      }
    }

    if (doubleKeys.size > 0) {
      const pds = await manager.find(PlayerDouble, {
        where: { double_doubleKey: In(Array.from(doubleKeys)) },
        select: {
          playerDoubleKey: true,
          player_profileKey: true,
          double_doubleKey: true,
        },
      });
      for (const pd of pds ?? []) {
        if (pd.player_profileKey != null && pd.player_profileKey > 0) {
          playerKeys.add(pd.player_profileKey);
        }
      }
    }

    return Array.from(playerKeys);
  }

  async computeForPlayers(
    manager: EntityManager,
    playerKeys: number[],
  ): Promise<Map<number, ComputedPlayerStats>> {
    const uniquePlayerKeys = Array.from(
      new Set(playerKeys.filter((k) => Number.isInteger(k) && k > 0)),
    );
    const result = new Map<number, ComputedPlayerStats>();
    for (const pk of uniquePlayerKeys) {
      result.set(pk, emptyComputedPlayerStats());
    }
    if (uniquePlayerKeys.length === 0) return result;

    const playerDoubles = await manager.find(PlayerDouble, {
      where: { player_profileKey: In(uniquePlayerKeys) },
      select: {
        playerDoubleKey: true,
        player_profileKey: true,
        double_doubleKey: true,
      },
    });

    const doublesByPlayer = new Map<number, Set<number>>();
    const allDoubleKeys = new Set<number>();
    for (const pk of uniquePlayerKeys) {
      doublesByPlayer.set(pk, new Set<number>());
    }
    for (const pd of playerDoubles ?? []) {
      if (pd.player_profileKey != null && pd.double_doubleKey != null) {
        doublesByPlayer.get(pd.player_profileKey)?.add(pd.double_doubleKey);
        allDoubleKeys.add(pd.double_doubleKey);
      }
    }

    const pmQb = manager
      .getRepository(PlayerMatch)
      .createQueryBuilder('pm')
      .select('DISTINCT pm.match_matchKey', 'matchKey')
      .where('pm.player_profileKey IN (:...playerKeys)', {
        playerKeys: uniquePlayerKeys,
      });

    if (allDoubleKeys.size > 0) {
      pmQb.orWhere('pm.double_doubleKey IN (:...doubleKeys)', {
        doubleKeys: Array.from(allDoubleKeys),
      });
    }

    const rawRows = await pmQb.getRawMany<{ matchKey: number | string }>();
    const matchKeys = Array.from(
      new Set(
        (rawRows ?? [])
          .map((r) => Number(r.matchKey))
          .filter((k) => Number.isInteger(k) && k > 0),
      ),
    );
    if (matchKeys.length === 0) return result;

    const matches = await manager.find(Match, {
      where: { matchKey: In(matchKeys) },
      relations: {
        tournamentStage: true,
        playerMatches: true,
        sets: true,
        recordStatusMatches: {
          matchStatus: true,
        },
        winnerParticipation: true,
      },
    });

    interface PlayerMatchEntry {
      matchKey: number;
      tourKey: number;
      roundNumber: number;
      matchDateMs: number;
      setsFor: number;
      setsAgainst: number;
      gamesFor: number;
      gamesAgainst: number;
      didWin: boolean;
    }

    const entriesByPlayer = new Map<number, PlayerMatchEntry[]>();
    for (const pk of uniquePlayerKeys) {
      entriesByPlayer.set(pk, []);
    }

    for (const m of matches ?? []) {
      const status = latestMatchStatusName(m.recordStatusMatches);
      if (m.isBye || status === 'BYE' || !TERMINAL_MATCH_STATUSES.has(status)) {
        continue;
      }

      const pms = m.playerMatches ?? [];
      const sortedSets = [...(m.sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
      const tourKey = m.tournamentStage?.tournament_tourKey ?? 0;

      for (const pk of uniquePlayerKeys) {
        const myDoubleKeys = doublesByPlayer.get(pk) ?? new Set<number>();
        const myPm = pms.find(
          (pm) =>
            pm.player_profileKey === pk ||
            (pm.double_doubleKey != null && myDoubleKeys.has(pm.double_doubleKey)),
        );
        if (!myPm) continue;

        const oppPm = pms.find((pm) => pm.slotNumber !== myPm.slotNumber);
        const isSlot1 = myPm.slotNumber === 1;

        let setsFor = 0;
        let setsAgainst = 0;
        let gamesFor = 0;
        let gamesAgainst = 0;

        for (const s of sortedSets) {
          const gFor = isSlot1 ? s.gamesPlayerOne : s.gamesPlayerTwo;
          const gAg = isSlot1 ? s.gamesPlayerTwo : s.gamesPlayerOne;
          const tFor = isSlot1 ? s.tiePlayerOne : s.tiePlayerTwo;
          const tAg = isSlot1 ? s.tiePlayerTwo : s.tiePlayerOne;

          gamesFor += gFor;
          gamesAgainst += gAg;

          if (s.superTieBreak) {
            if (gFor > gAg || (gFor === gAg && (tFor ?? 0) > (tAg ?? 0))) {
              setsFor += 1;
            } else if (gAg > gFor || (gFor === gAg && (tAg ?? 0) > (tFor ?? 0))) {
              setsAgainst += 1;
            }
          } else if (gFor > gAg) {
            setsFor += 1;
          } else if (gAg > gFor) {
            setsAgainst += 1;
          } else if (s.tieBreak) {
            if ((tFor ?? 0) > (tAg ?? 0)) {
              setsFor += 1;
            } else if ((tAg ?? 0) > (tFor ?? 0)) {
              setsAgainst += 1;
            }
          }
        }

        let didWin: boolean;
        if (m.winnerParticipation) {
          didWin =
            m.winnerParticipation.player_profileKey === pk ||
            (m.winnerParticipation.double_doubleKey != null &&
              myDoubleKeys.has(m.winnerParticipation.double_doubleKey));
        } else {
          didWin = setsFor > setsAgainst;
        }

        const rawDate = myPm.matchDate ?? oppPm?.matchDate ?? null;
        const matchDateMs = rawDate
          ? new Date(rawDate).getTime()
          : Number.NEGATIVE_INFINITY;

        entriesByPlayer.get(pk)!.push({
          matchKey: m.matchKey,
          tourKey,
          roundNumber: m.roundNumber,
          matchDateMs: Number.isFinite(matchDateMs)
            ? matchDateMs
            : Number.NEGATIVE_INFINITY,
          setsFor,
          setsAgainst,
          gamesFor,
          gamesAgainst,
          didWin,
        });
      }
    }

    for (const pk of uniquePlayerKeys) {
      const entries = entriesByPlayer.get(pk) ?? [];
      if (entries.length === 0) continue;

      entries.sort((a, b) => {
        if (a.matchDateMs !== b.matchDateMs) return a.matchDateMs - b.matchDateMs;
        if (a.tourKey !== b.tourKey) return a.tourKey - b.tourKey;
        if (a.roundNumber !== b.roundNumber) return a.roundNumber - b.roundNumber;
        return a.matchKey - b.matchKey;
      });

      let matchesWon = 0;
      let matchesLost = 0;
      let setsWon = 0;
      let setsLost = 0;
      let gamesWon = 0;
      let gamesLost = 0;
      let run = 0;
      let bestWinStreak = 0;

      for (const e of entries) {
        if (e.didWin) {
          matchesWon += 1;
          run += 1;
          if (run > bestWinStreak) bestWinStreak = run;
        } else {
          matchesLost += 1;
          run = 0;
        }
        setsWon += e.setsFor;
        setsLost += e.setsAgainst;
        gamesWon += e.gamesFor;
        gamesLost += e.gamesAgainst;
      }

      const matchesPlayed = matchesWon + matchesLost;
      result.set(pk, {
        matchesPlayed,
        matchesWon,
        matchesLost,
        averageMatchesWon: roundPct(matchesWon, matchesPlayed),
        setsWon,
        setsLost,
        averageSetsWon: roundPct(setsWon, setsWon + setsLost),
        gamesWon,
        gamesLost,
        averageGamesWon: roundPct(gamesWon, gamesWon + gamesLost),
        currentWinStreak: run,
        bestWinStreak,
      });
    }

    return result;
  }

  async syncPlayersStatsWithManager(
    manager: EntityManager,
    playerKeys: number[],
  ): Promise<void> {
    const uniquePlayerKeys = Array.from(
      new Set(playerKeys.filter((k) => Number.isInteger(k) && k > 0)),
    );
    if (uniquePlayerKeys.length === 0) return;

    const computedMap = await this.computeForPlayers(manager, uniquePlayerKeys);
    const existingRows = await manager.find(Stats, {
      where: { player_profileKey: In(uniquePlayerKeys) },
    });
    const existingByPlayer = new Map<number, Stats>();
    for (const row of existingRows ?? []) {
      if (row.player_profileKey != null) {
        existingByPlayer.set(row.player_profileKey, row);
      }
    }

    for (const pk of uniquePlayerKeys) {
      const stats = computedMap.get(pk) ?? emptyComputedPlayerStats();
      const payload = {
        matchesPlayed: stats.matchesPlayed,
        matchesWon: stats.matchesWon,
        matchesLost: stats.matchesLost,
        averageMatchesWon: stats.averageMatchesWon,
        setsWon: stats.setsWon,
        setsLost: stats.setsLost,
        averageSetsWon: stats.averageSetsWon,
        gamesWon: stats.gamesWon,
        gamesLost: stats.gamesLost,
        averageGamesWon: stats.averageGamesWon,
      };
      const existing = existingByPlayer.get(pk);
      if (existing) {
        await manager.update(Stats, { statsKey: existing.statsKey }, payload);
      } else {
        await manager.save(
          Stats,
          manager.create(Stats, {
            ...payload,
            player_profileKey: pk,
            participation_parKey: null,
          }),
        );
      }
    }
  }
}
