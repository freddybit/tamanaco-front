import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { StageParticipation } from '../entities/stage-participation';
import { Match } from '../entities/match.entity';
import { Set as MatchSet } from '../entities/set.entity';
import { PlayerMatch } from '../entities/player-match.entity';
import { MatchStatus } from '../entities/match-status.entity';
import { RecordStatusMatch } from '../entities/record-status-match.entity';
import { Participation } from '../entities/participation.entity';
import { Tournament } from '../entities/tournament.entity';
import { SeedingService } from './seeding.service';
import { PlayerStatsSyncService } from '../../shared/services/player-stats-sync.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import {
  buildDoubleEliminationPlan,
  buildRoundRobinPairings,
  buildSerpentineGroups,
  buildSingleEliminationPlan,
  buildSwissNextRound,
  type PlannedMatch,
} from '../utils/bracket-generator.util';
import {
  DEFAULT_STAGE_CONFIG,
  TERMINAL_MATCH_STATUSES,
  type ReplaceParticipantResponseDto,
  type StageConfig,
} from '../interfaces/tournament.interfaces';
import {
  extractPlayerKeysFromPlayerMatch,
  formatPlayerMatchLabel,
  latestMatchStatusName,
} from '../utils/tournament-helpers.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import type {
  ReplaceGroupParticipantDto,
  SwapParticipantsDto,
} from '../dto/stage.dto';

@Injectable()
export class StageEngineService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly seedingService: SeedingService,
    @Optional()
    private readonly playerStatsSyncService?: PlayerStatsSyncService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async resolveMatchStatus(manager: EntityManager, statusName: string): Promise<MatchStatus> {
    let status = await manager.findOne(MatchStatus, { where: { statusName } });
    if (!status) {
      status = await manager.save(
        MatchStatus,
        manager.create(MatchStatus, {
          statusName,
          statusDescription: statusName,
        }),
      );
    }
    return status;
  }

  private async upsertPlayerMatchSlot(
    manager: EntityManager,
    matchKey: number,
    slotNumber: 1 | 2,
    participation: Participation | undefined | null,
  ): Promise<void> {
    await manager.delete(PlayerMatch, { match_matchKey: matchKey, slotNumber });
    if (!participation) return;

    await manager.save(
      PlayerMatch,
      manager.create(PlayerMatch, {
        matchDate: new Date(),
        slotNumber,
        match_matchKey: matchKey,
        player_profileKey: participation.player_profileKey,
        double_doubleKey: participation.double_doubleKey,
      }),
    );
  }

  private async persistBracketPlan(
    manager: EntityManager,
    stageKey: number,
    plan: PlannedMatch[],
    participationMap: Map<number, Participation>,
  ): Promise<Match[]> {
    const pendingStatus = await this.resolveMatchStatus(manager, 'PENDING');
    const byeStatus = await this.resolveMatchStatus(manager, 'BYE');

    const createdByTemp = new Map<string, Match>();

    // First pass: create match rows without links
    for (const pm of plan) {
      const saved = await manager.save(
        Match,
        manager.create(Match, {
          roundNumber: pm.roundNumber,
          matchOrder: pm.matchOrder,
          isBye: pm.isBye,
          isWalkover: false,
          isRetired: false,
          winnerParticipationKey: pm.autoWinnerParKey,
          tournamentStage_tournamentStageKey: stageKey,
        }),
      );
      createdByTemp.set(pm.tempId, saved);
    }

    // Second pass: wire nextWinner / nextLoser FKs, PlayerMatch slots, and initial status
    const savedMatches: Match[] = [];
    for (const pm of plan) {
      const entity = createdByTemp.get(pm.tempId)!;
      entity.nextWinnerMatchKey = pm.nextWinnerTempId
        ? createdByTemp.get(pm.nextWinnerTempId)?.matchKey ?? null
        : null;
      entity.nextWinnerSlot = pm.nextWinnerSlot;
      entity.nextLoserMatchKey = pm.nextLoserTempId
        ? createdByTemp.get(pm.nextLoserTempId)?.matchKey ?? null
        : null;
      entity.nextLoserSlot = pm.nextLoserSlot;

      const updated = await manager.save(Match, entity);

      if (pm.slot1ParKey != null) {
        await this.upsertPlayerMatchSlot(
          manager,
          updated.matchKey,
          1,
          participationMap.get(pm.slot1ParKey),
        );
      }
      if (pm.slot2ParKey != null) {
        await this.upsertPlayerMatchSlot(
          manager,
          updated.matchKey,
          2,
          participationMap.get(pm.slot2ParKey),
        );
      }

      const initialStatus = pm.isBye ? byeStatus : pendingStatus;
      await manager.save(
        RecordStatusMatch,
        manager.create(RecordStatusMatch, {
          dateRecordStatusMatch: new Date(),
          matchStatus_matchStatusKey: initialStatus.matchStatusKey,
          match_matchKey: updated.matchKey,
        }),
      );

      savedMatches.push(updated);
    }

    return savedMatches;
  }

  private async hasPlayedMatches(manager: EntityManager, stageKeys: number[]): Promise<boolean> {
    if (stageKeys.length === 0) return false;
    const matches = await manager.find(Match, {
      where: { tournamentStage_tournamentStageKey: In(stageKeys) },
      relations: { recordStatusMatches: { matchStatus: true } },
    });
    return matches.some((m) => {
      const st = latestMatchStatusName(m.recordStatusMatches);
      return TERMINAL_MATCH_STATUSES.has(st) && st !== 'BYE';
    });
  }

  async generate(tourKey: number, stageKey: number, forceReset = false) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const tournament = await queryRunner.manager.findOne(Tournament, {
        where: { tourKey },
      });
      if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
        relations: {
          SubStages: true,
          StageParticipations: {
            Participation: {
              player: { playerTennisCategories: true },
              double: { playerDoubles: { player: { playerTennisCategories: true } } },
            },
          },
        },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      if (stage.controlMode === 'MANUAL') {
        throw new BadRequestException(
          'Esta fase está en modo MANUAL; crea los grupos y partidos manualmente o cambia el modo a AUTO / SEMI_MANUAL.',
        );
      }

      const subStageKeys = (stage.SubStages ?? []).map((s) => s.tournamentStageKey);
      const allStageKeys = [stage.tournamentStageKey, ...subStageKeys];

      const played = await this.hasPlayedMatches(queryRunner.manager, allStageKeys);
      if (played && !forceReset) {
        throw new ConflictException(
          'La fase ya tiene partidos con resultado registrado. Envía forceReset: true para regenerar.',
        );
      }

      const stageParticipations = stage.StageParticipations ?? [];
      if (stageParticipations.length === 0) {
        throw new BadRequestException(
          'La fase no tiene participantes asignados para generar el cuadro.',
        );
      }

      const config: Required<StageConfig> = {
        ...DEFAULT_STAGE_CONFIG,
        ...(stage.stageConfig ?? {}),
      };

      const seeded = this.seedingService.sortSeededParticipants(
        stageParticipations,
        tournament.tennisCategory_catKey,
        config.doublesSeedingMode,
      );

      const participationMap = new Map<number, Participation>();
      for (const sp of stageParticipations) {
        if (sp.Participation) {
          participationMap.set(sp.Participation_parKey, sp.Participation);
        }
      }

      // Clear existing matches and sub-stages for regeneration
      await queryRunner.manager.delete(Match, {
        tournamentStage_tournamentStageKey: In(allStageKeys),
      });
      if (subStageKeys.length > 0) {
        await queryRunner.manager.delete(TournamentStage, {
          tournamentStageKey: In(subStageKeys),
        });
      }

      const createdSubStages: TournamentStage[] = [];
      let createdMatches: Match[] = [];

      if (stage.format === 'ROUND_ROBIN') {
        const groups = buildSerpentineGroups(seeded, config.groupCount);
        const pendingStatus = await this.resolveMatchStatus(queryRunner.manager, 'PENDING');

        for (let gIdx = 0; gIdx < groups.length; gIdx++) {
          const letter = String.fromCharCode(65 + (gIdx % 26));
          const groupLabel =
            gIdx < 26 ? `Grupo ${letter}` : `Grupo ${gIdx + 1}`;
          const subStage = await queryRunner.manager.save(
            TournamentStage,
            queryRunner.manager.create(TournamentStage, {
              stageName: groupLabel,
              tournamentStageType: 'GROUP',
              stageOrder: gIdx + 1,
              format: 'ROUND_ROBIN',
              controlMode: stage.controlMode,
              status: stage.controlMode === 'SEMI_MANUAL' ? 'DRAFT' : 'READY',
              stageConfig: config,
              tournament_tourKey: tourKey,
              tournamentStage_tournamentStageKey: stage.tournamentStageKey,
            }),
          );
          createdSubStages.push(subStage);

          const groupMembers = groups[gIdx];
          for (const gm of groupMembers) {
            await queryRunner.manager.save(
              StageParticipation,
              queryRunner.manager.create(StageParticipation, {
                TournamentStage_tournamentStageKey: subStage.tournamentStageKey,
                Participation_parKey: gm.participationKey,
                seedNumber: gm.seedNumber,
                entryType: 'MANUAL',
              }),
            );
          }

          const pairings = buildRoundRobinPairings(
            groupMembers.map((gm) => gm.participationKey),
            config.roundsPerPair,
          );
          for (const pair of pairings) {
            const m = await queryRunner.manager.save(
              Match,
              queryRunner.manager.create(Match, {
                roundNumber: pair.roundNumber,
                matchOrder: pair.matchOrder,
                isBye: false,
                isWalkover: false,
                isRetired: false,
                tournamentStage_tournamentStageKey: subStage.tournamentStageKey,
              }),
            );
            await this.upsertPlayerMatchSlot(
              queryRunner.manager,
              m.matchKey,
              1,
              participationMap.get(pair.slot1ParKey),
            );
            await this.upsertPlayerMatchSlot(
              queryRunner.manager,
              m.matchKey,
              2,
              participationMap.get(pair.slot2ParKey),
            );
            await queryRunner.manager.save(
              RecordStatusMatch,
              queryRunner.manager.create(RecordStatusMatch, {
                dateRecordStatusMatch: new Date(),
                matchStatus_matchStatusKey: pendingStatus.matchStatusKey,
                match_matchKey: m.matchKey,
              }),
            );
            createdMatches.push(m);
          }
        }
      } else if (stage.format === 'SINGLE_ELIMINATION') {
        const plan = buildSingleEliminationPlan(seeded, Boolean(config.hasThirdPlaceMatch));
        createdMatches = await this.persistBracketPlan(
          queryRunner.manager,
          stage.tournamentStageKey,
          plan,
          participationMap,
        );
      } else if (stage.format === 'DOUBLE_ELIMINATION') {
        const plan = buildDoubleEliminationPlan(seeded);
        createdMatches = await this.persistBracketPlan(
          queryRunner.manager,
          stage.tournamentStageKey,
          plan,
          participationMap,
        );
      } else if (stage.format === 'SWISS') {
        const candidates = seeded.map((s, idx) => ({
          participationKey: s.participationKey,
          points: 0,
          seedOrder: idx + 1,
          hadBye: false,
        }));
        const { pairings, byeParKey } = buildSwissNextRound(candidates, new Set());
        const pendingStatus = await this.resolveMatchStatus(queryRunner.manager, 'PENDING');
        const byeStatus = await this.resolveMatchStatus(queryRunner.manager, 'BYE');

        let order = 1;
        for (const pair of pairings) {
          const m = await queryRunner.manager.save(
            Match,
            queryRunner.manager.create(Match, {
              roundNumber: 1,
              matchOrder: order++,
              isBye: false,
              isWalkover: false,
              isRetired: false,
              tournamentStage_tournamentStageKey: stage.tournamentStageKey,
            }),
          );
          await this.upsertPlayerMatchSlot(
            queryRunner.manager,
            m.matchKey,
            1,
            participationMap.get(pair.slot1ParKey),
          );
          await this.upsertPlayerMatchSlot(
            queryRunner.manager,
            m.matchKey,
            2,
            participationMap.get(pair.slot2ParKey),
          );
          await queryRunner.manager.save(
            RecordStatusMatch,
            queryRunner.manager.create(RecordStatusMatch, {
              dateRecordStatusMatch: new Date(),
              matchStatus_matchStatusKey: pendingStatus.matchStatusKey,
              match_matchKey: m.matchKey,
            }),
          );
          createdMatches.push(m);
        }

        if (byeParKey != null) {
          const byeMatch = await queryRunner.manager.save(
            Match,
            queryRunner.manager.create(Match, {
              roundNumber: 1,
              matchOrder: order,
              isBye: true,
              isWalkover: false,
              isRetired: false,
              winnerParticipationKey: byeParKey,
              tournamentStage_tournamentStageKey: stage.tournamentStageKey,
            }),
          );
          await this.upsertPlayerMatchSlot(
            queryRunner.manager,
            byeMatch.matchKey,
            1,
            participationMap.get(byeParKey),
          );
          await queryRunner.manager.save(
            RecordStatusMatch,
            queryRunner.manager.create(RecordStatusMatch, {
              dateRecordStatusMatch: new Date(),
              matchStatus_matchStatusKey: byeStatus.matchStatusKey,
              match_matchKey: byeMatch.matchKey,
            }),
          );
          createdMatches.push(byeMatch);
        }
      } else {
        throw new BadRequestException(
          `El formato '${stage.format}' no admite generación automática.`,
        );
      }

      stage.status = stage.controlMode === 'SEMI_MANUAL' ? 'DRAFT' : 'READY';
      await queryRunner.manager.update(
        TournamentStage,
        { tournamentStageKey: stage.tournamentStageKey },
        { status: stage.status },
      );

      await queryRunner.commitTransaction();

      if (this.notificationsService && stage.status === 'READY') {
        void this.notifyStageMatchesAssigned(
          tourKey,
          [stage.tournamentStageKey, ...createdSubStages.map((s) => s.tournamentStageKey)],
          tournament.tourName,
        ).catch(() => undefined);
      }

      return {
        stage: {
          tournamentStageKey: stage.tournamentStageKey,
          stageName: stage.stageName,
          format: stage.format,
          controlMode: stage.controlMode,
          status: stage.status,
        },
        subStages: createdSubStages.map((s) => ({
          tournamentStageKey: s.tournamentStageKey,
          stageName: s.stageName,
          status: s.status,
        })),
        matchesCount: createdMatches.length,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al generar la fase');
    } finally {
      await queryRunner.release();
    }
  }

  async confirmStage(tourKey: number, stageKey: number) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
        relations: { SubStages: true },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      stage.status = 'READY';
      await queryRunner.manager.update(
        TournamentStage,
        { tournamentStageKey: stage.tournamentStageKey },
        { status: 'READY' },
      );

      for (const sub of stage.SubStages ?? []) {
        if (sub.status === 'DRAFT') {
          sub.status = 'READY';
          await queryRunner.manager.update(
            TournamentStage,
            { tournamentStageKey: sub.tournamentStageKey },
            { status: 'READY' },
          );
        }
      }

      await queryRunner.commitTransaction();
      if (this.notificationsService) {
        void this.notifyStageMatchesAssigned(
          tourKey,
          [
            stage.tournamentStageKey,
            ...(stage.SubStages ?? []).map((s) => s.tournamentStageKey),
          ],
        ).catch(() => undefined);
      }
      return {
        tournamentStageKey: stage.tournamentStageKey,
        stageName: stage.stageName,
        status: stage.status,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al confirmar la fase');
    } finally {
      await queryRunner.release();
    }
  }

  private isSameEntity(pm: PlayerMatch, p: Participation): boolean {
    return p.player_profileKey != null
      ? pm.player_profileKey === p.player_profileKey
      : pm.double_doubleKey === p.double_doubleKey;
  }

  private isPlayedNonBye(match: Match): boolean {
    const st = latestMatchStatusName(match.recordStatusMatches);
    return TERMINAL_MATCH_STATUSES.has(st) && st !== 'BYE';
  }

  private async resetPlayedMatchesInTx(
    manager: EntityManager,
    playedMatches: Match[],
  ): Promise<void> {
    if (playedMatches.length === 0) return;

    const matchIds = playedMatches.map((m) => m.matchKey);
    await manager.delete(MatchSet, { match_matchKey: In(matchIds) });

    const pendingStatus = await this.resolveMatchStatus(manager, 'PENDING');
    for (const match of playedMatches) {
      await manager.update(
        Match,
        { matchKey: match.matchKey },
        {
          winnerParticipationKey: null,
          isWalkover: false,
          isRetired: false,
        },
      );
      await manager.save(
        RecordStatusMatch,
        manager.create(RecordStatusMatch, {
          dateRecordStatusMatch: new Date(),
          matchStatus_matchStatusKey: pendingStatus.matchStatusKey,
          match_matchKey: match.matchKey,
        }),
      );
    }
  }

  async replaceParticipant(
    tourKey: number,
    parentStageKey: number,
    dto: ReplaceGroupParticipantDto,
  ): Promise<ReplaceParticipantResponseDto> {
    if (dto.outgoingParticipationKey === dto.incomingParticipationKey) {
      throw new BadRequestException(
        'El participante entrante debe ser diferente al participante saliente.',
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const groupStage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: dto.groupStageKey, tournament_tourKey: tourKey },
      });
      if (!groupStage) {
        throw new NotFoundException(
          `El grupo o fase #${dto.groupStageKey} no existe en este torneo.`,
        );
      }

      if (
        parentStageKey !== dto.groupStageKey &&
        groupStage.tournamentStage_tournamentStageKey !== parentStageKey
      ) {
        throw new BadRequestException(
          `El grupo #${dto.groupStageKey} no pertenece a la fase #${parentStageKey}.`,
        );
      }

      const [outgoingPar, incomingPar] = await Promise.all([
        queryRunner.manager.findOne(Participation, {
          where: { partKey: dto.outgoingParticipationKey, tournament_tourKey: tourKey },
        }),
        queryRunner.manager.findOne(Participation, {
          where: { partKey: dto.incomingParticipationKey, tournament_tourKey: tourKey },
        }),
      ]);
      if (!outgoingPar || !incomingPar) {
        throw new NotFoundException(
          'Una o ambas inscripciones no pertenecen a este torneo.',
        );
      }

      const [spOut, spIn] = await Promise.all([
        queryRunner.manager.findOne(StageParticipation, {
          where: {
            TournamentStage_tournamentStageKey: dto.groupStageKey,
            Participation_parKey: dto.outgoingParticipationKey,
          },
        }),
        queryRunner.manager.findOne(StageParticipation, {
          where: {
            TournamentStage_tournamentStageKey: dto.groupStageKey,
            Participation_parKey: dto.incomingParticipationKey,
          },
        }),
      ]);
      if (!spOut) {
        throw new BadRequestException(
          'El participante saliente no está asignado en este grupo.',
        );
      }
      if (spIn) {
        throw new ConflictException(
          'El participante seleccionado ya forma parte de este grupo. Usa la opción de intercambio si deseas cambiar posiciones.',
        );
      }

      const groupMatches = await queryRunner.manager.find(Match, {
        where: { tournamentStage_tournamentStageKey: dto.groupStageKey },
        relations: { playerMatches: true, recordStatusMatches: { matchStatus: true } },
      });

      const affectedMatches = (groupMatches ?? []).filter((m) =>
        (m.playerMatches ?? []).some((pm) => this.isSameEntity(pm, outgoingPar)),
      );
      const affectedPlayed = affectedMatches.filter((m) => this.isPlayedNonBye(m));

      if (affectedPlayed.length > 0 && !dto.confirmResetPlayedMatches) {
        throw new ConflictException({
          code: 'RESET_CONFIRMATION_REQUIRED',
          affectedMatchesCount: affectedPlayed.length,
          message: `Este participante ya disputó ${affectedPlayed.length} partido(s). Confirma para reiniciar esos resultados y realizar el reemplazo.`,
        });
      }

      const affectedPlayedMatchKeys = affectedPlayed.map((m) => m.matchKey);
      const affectedPlayerKeysBefore =
        this.playerStatsSyncService && affectedPlayedMatchKeys.length > 0
          ? await this.playerStatsSyncService.extractMatchPlayerKeys(
              queryRunner.manager,
              affectedPlayedMatchKeys,
            )
          : [];

      await this.resetPlayedMatchesInTx(queryRunner.manager, affectedPlayed);

      await queryRunner.manager.update(
        StageParticipation,
        { stageParticipationKey: spOut.stageParticipationKey },
        {
          Participation_parKey: dto.incomingParticipationKey,
          manualTiebreakRank: null,
        },
      );

      let updatedMatches = 0;
      for (const match of affectedMatches) {
        let touched = false;
        for (const pm of match.playerMatches ?? []) {
          if (this.isSameEntity(pm, outgoingPar)) {
            pm.player_profileKey = incomingPar.player_profileKey;
            pm.double_doubleKey = incomingPar.double_doubleKey;
            await queryRunner.manager.save(PlayerMatch, pm);
            touched = true;
          }
        }
        if (touched) {
          if (
            match.isBye &&
            match.winnerParticipationKey === dto.outgoingParticipationKey
          ) {
            await queryRunner.manager.update(
              Match,
              { matchKey: match.matchKey },
              { winnerParticipationKey: dto.incomingParticipationKey },
            );
          }
          updatedMatches += 1;
        }
      }

      if (this.playerStatsSyncService && affectedPlayedMatchKeys.length > 0) {
        const affectedPlayerKeysAfter =
          await this.playerStatsSyncService.extractMatchPlayerKeys(
            queryRunner.manager,
            affectedPlayedMatchKeys,
          );
        const allPlayerKeys = Array.from(
          new Set([...affectedPlayerKeysBefore, ...affectedPlayerKeysAfter]),
        );
        if (allPlayerKeys.length > 0) {
          await this.playerStatsSyncService.syncPlayersStatsWithManager(
            queryRunner.manager,
            allPlayerKeys,
          );
        }
      }

      await queryRunner.commitTransaction();
      if (this.notificationsService && updatedMatches > 0) {
        void this.notifyStageMatchesAssigned(
          tourKey,
          [dto.groupStageKey],
        ).catch(() => undefined);
      }
      return {
        groupStageKey: dto.groupStageKey,
        outgoingParticipationKey: dto.outgoingParticipationKey,
        incomingParticipationKey: dto.incomingParticipationKey,
        updatedMatches,
        resetMatchesCount: affectedPlayed.length,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al reemplazar participante en el grupo');
    } finally {
      await queryRunner.release();
    }
  }

  async swapParticipants(tourKey: number, dto: SwapParticipantsDto) {
    if (
      dto.sourceStageKey === dto.targetStageKey &&
      dto.sourceParticipationKey === dto.targetParticipationKey
    ) {
      throw new BadRequestException('No puedes intercambiar un participante consigo mismo.');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const [srcStage, dstStage] = await Promise.all([
        queryRunner.manager.findOne(TournamentStage, {
          where: { tournamentStageKey: dto.sourceStageKey, tournament_tourKey: tourKey },
        }),
        queryRunner.manager.findOne(TournamentStage, {
          where: { tournamentStageKey: dto.targetStageKey, tournament_tourKey: tourKey },
        }),
      ]);
      if (!srcStage || !dstStage) {
        throw new NotFoundException('Una o ambas fases especificadas no existen en este torneo.');
      }

      const [srcPar, dstPar] = await Promise.all([
        queryRunner.manager.findOne(Participation, {
          where: { partKey: dto.sourceParticipationKey, tournament_tourKey: tourKey },
        }),
        queryRunner.manager.findOne(Participation, {
          where: { partKey: dto.targetParticipationKey, tournament_tourKey: tourKey },
        }),
      ]);
      if (!srcPar || !dstPar) {
        throw new NotFoundException('Una o ambas inscripciones no pertenecen a este torneo.');
      }

      const stageIds = [...new Set([dto.sourceStageKey, dto.targetStageKey])];
      const matches = await queryRunner.manager.find(Match, {
        where: { tournamentStage_tournamentStageKey: In(stageIds) },
        relations: { playerMatches: true, recordStatusMatches: { matchStatus: true } },
      });

      const affectedMatches = (matches ?? []).filter((match) =>
        (match.playerMatches ?? []).some(
          (pm) =>
            (match.tournamentStage_tournamentStageKey === dto.sourceStageKey &&
              this.isSameEntity(pm, srcPar)) ||
            (match.tournamentStage_tournamentStageKey === dto.targetStageKey &&
              this.isSameEntity(pm, dstPar)),
        ),
      );
      const affectedPlayed = affectedMatches.filter((m) => this.isPlayedNonBye(m));

      if (affectedPlayed.length > 0 && !dto.confirmResetPlayedMatches) {
        throw new ConflictException({
          code: 'RESET_CONFIRMATION_REQUIRED',
          affectedMatchesCount: affectedPlayed.length,
          message: `Uno o ambos participantes ya disputaron ${affectedPlayed.length} partido(s). Confirma para reiniciar esos resultados y realizar el intercambio.`,
        });
      }

      const swapPlayedMatchKeys = affectedPlayed.map((m) => m.matchKey);
      const swapPlayerKeysBefore =
        this.playerStatsSyncService && swapPlayedMatchKeys.length > 0
          ? await this.playerStatsSyncService.extractMatchPlayerKeys(
              queryRunner.manager,
              swapPlayedMatchKeys,
            )
          : [];

      await this.resetPlayedMatchesInTx(queryRunner.manager, affectedPlayed);

      // Swap StageParticipation if moving across different stages
      if (dto.sourceStageKey !== dto.targetStageKey) {
        const spA = await queryRunner.manager.findOne(StageParticipation, {
          where: {
            TournamentStage_tournamentStageKey: dto.sourceStageKey,
            Participation_parKey: dto.sourceParticipationKey,
          },
        });
        const spB = await queryRunner.manager.findOne(StageParticipation, {
          where: {
            TournamentStage_tournamentStageKey: dto.targetStageKey,
            Participation_parKey: dto.targetParticipationKey,
          },
        });
        if (!spA || !spB) {
          throw new BadRequestException(
            'Ambos participantes deben estar asignados en sus respectivas fases antes de intercambiar.',
          );
        }

        // Remove both first to satisfy UNIQUE (stage, participation)
        await queryRunner.manager.delete(StageParticipation, {
          stageParticipationKey: In([spA.stageParticipationKey, spB.stageParticipationKey]),
        });
        await queryRunner.manager.save(StageParticipation, [
          queryRunner.manager.create(StageParticipation, {
            TournamentStage_tournamentStageKey: dto.sourceStageKey,
            Participation_parKey: dto.targetParticipationKey,
            seedNumber: spA.seedNumber,
            entryType: spA.entryType,
            manualSlot: spA.manualSlot,
            manualTiebreakRank: null,
          }),
          queryRunner.manager.create(StageParticipation, {
            TournamentStage_tournamentStageKey: dto.targetStageKey,
            Participation_parKey: dto.sourceParticipationKey,
            seedNumber: spB.seedNumber,
            entryType: spB.entryType,
            manualSlot: spB.manualSlot,
            manualTiebreakRank: null,
          }),
        ]);
      }

      let updatedMatches = 0;
      for (const match of affectedMatches) {
        let touched = false;
        for (const pm of match.playerMatches ?? []) {
          if (
            this.isSameEntity(pm, srcPar) &&
            match.tournamentStage_tournamentStageKey === dto.sourceStageKey
          ) {
            pm.player_profileKey = dstPar.player_profileKey;
            pm.double_doubleKey = dstPar.double_doubleKey;
            await queryRunner.manager.save(PlayerMatch, pm);
            touched = true;
          } else if (
            this.isSameEntity(pm, dstPar) &&
            match.tournamentStage_tournamentStageKey === dto.targetStageKey
          ) {
            pm.player_profileKey = srcPar.player_profileKey;
            pm.double_doubleKey = srcPar.double_doubleKey;
            await queryRunner.manager.save(PlayerMatch, pm);
            touched = true;
          }
        }
        if (touched) {
          if (match.isBye) {
            if (match.winnerParticipationKey === dto.sourceParticipationKey) {
              await queryRunner.manager.update(
                Match,
                { matchKey: match.matchKey },
                { winnerParticipationKey: dto.targetParticipationKey },
              );
            } else if (match.winnerParticipationKey === dto.targetParticipationKey) {
              await queryRunner.manager.update(
                Match,
                { matchKey: match.matchKey },
                { winnerParticipationKey: dto.sourceParticipationKey },
              );
            }
          }
          updatedMatches += 1;
        }
      }

      if (this.playerStatsSyncService && swapPlayedMatchKeys.length > 0) {
        const swapPlayerKeysAfter =
          await this.playerStatsSyncService.extractMatchPlayerKeys(
            queryRunner.manager,
            swapPlayedMatchKeys,
          );
        const allSwapPlayerKeys = Array.from(
          new Set([...swapPlayerKeysBefore, ...swapPlayerKeysAfter]),
        );
        if (allSwapPlayerKeys.length > 0) {
          await this.playerStatsSyncService.syncPlayersStatsWithManager(
            queryRunner.manager,
            allSwapPlayerKeys,
          );
        }
      }

      await queryRunner.commitTransaction();
      if (this.notificationsService && updatedMatches > 0) {
        void this.notifyStageMatchesAssigned(tourKey, stageIds).catch(
          () => undefined,
        );
      }
      return {
        updatedStages: stageIds,
        updatedMatches,
        resetMatchesCount: affectedPlayed.length,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al intercambiar participantes');
    } finally {
      await queryRunner.release();
    }
  }

  async generateSwissNextRound(tourKey: number, stageKey: number) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const tournament = await queryRunner.manager.findOne(Tournament, {
        where: { tourKey },
      });
      if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
        relations: {
          StageParticipations: {
            Participation: {
              player: { playerTennisCategories: true },
              double: { playerDoubles: { player: { playerTennisCategories: true } } },
            },
          },
          matches: {
            playerMatches: true,
            recordStatusMatches: { matchStatus: true },
          },
        },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);
      if (stage.format !== 'SWISS') {
        throw new BadRequestException('Esta acción solo aplica a fases en formato SWISS.');
      }

      const existingMatches = stage.matches ?? [];
      const unfinished = existingMatches.some(
        (m) => !TERMINAL_MATCH_STATUSES.has(latestMatchStatusName(m.recordStatusMatches)),
      );
      if (unfinished) {
        throw new ConflictException(
          'Debes cerrar todos los partidos de la ronda actual antes de generar la siguiente ronda Suiza.',
        );
      }

      const sps = stage.StageParticipations ?? [];
      const participationMap = new Map<number, Participation>();
      const entityToParKey = new Map<string, number>();
      for (const sp of sps) {
        if (sp.Participation) {
          participationMap.set(sp.Participation_parKey, sp.Participation);
          const ek =
            sp.Participation.player_profileKey != null
              ? `P-${sp.Participation.player_profileKey}`
              : `D-${sp.Participation.double_doubleKey}`;
          entityToParKey.set(ek, sp.Participation_parKey);
        }
      }

      const pointsByPar = new Map<number, number>();
      const hadByeSet = new Set<number>();
      const previousPairs = new Set<string>();
      const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

      const cfg = { ...DEFAULT_STAGE_CONFIG, ...(stage.stageConfig ?? {}) };
      for (const m of existingMatches) {
        if (m.isBye && m.winnerParticipationKey != null) {
          hadByeSet.add(m.winnerParticipationKey);
          pointsByPar.set(
            m.winnerParticipationKey,
            (pointsByPar.get(m.winnerParticipationKey) ?? 0) + cfg.pointsWin,
          );
          continue;
        }
        const pms = m.playerMatches ?? [];
        const keys = pms
          .map((pm) =>
            pm.player_profileKey != null
              ? entityToParKey.get(`P-${pm.player_profileKey}`)
              : entityToParKey.get(`D-${pm.double_doubleKey}`),
          )
          .filter((k): k is number => k != null);

        if (keys.length === 2) {
          previousPairs.add(pairKey(keys[0], keys[1]));
          if (m.winnerParticipationKey != null) {
            const winner = m.winnerParticipationKey;
            const loser = keys[0] === winner ? keys[1] : keys[0];
            pointsByPar.set(winner, (pointsByPar.get(winner) ?? 0) + cfg.pointsWin);
            pointsByPar.set(loser, (pointsByPar.get(loser) ?? 0) + cfg.pointsLoss);
          }
        }
      }

      const seeded = this.seedingService.sortSeededParticipants(
        sps,
        tournament.tennisCategory_catKey,
        cfg.doublesSeedingMode,
      );

      const candidates = seeded.map((s, idx) => ({
        participationKey: s.participationKey,
        points: pointsByPar.get(s.participationKey) ?? 0,
        seedOrder: idx + 1,
        hadBye: hadByeSet.has(s.participationKey),
      }));

      const nextRoundNumber =
        existingMatches.length > 0
          ? Math.max(...existingMatches.map((m) => m.roundNumber)) + 1
          : 1;

      const { pairings, byeParKey } = buildSwissNextRound(candidates, previousPairs);
      const pendingStatus = await this.resolveMatchStatus(queryRunner.manager, 'PENDING');
      const byeStatus = await this.resolveMatchStatus(queryRunner.manager, 'BYE');

      const created: Match[] = [];
      let order = 1;
      for (const p of pairings) {
        const m = await queryRunner.manager.save(
          Match,
          queryRunner.manager.create(Match, {
            roundNumber: nextRoundNumber,
            matchOrder: order++,
            isBye: false,
            isWalkover: false,
            isRetired: false,
            tournamentStage_tournamentStageKey: stageKey,
          }),
        );
        await this.upsertPlayerMatchSlot(
          queryRunner.manager,
          m.matchKey,
          1,
          participationMap.get(p.slot1ParKey),
        );
        await this.upsertPlayerMatchSlot(
          queryRunner.manager,
          m.matchKey,
          2,
          participationMap.get(p.slot2ParKey),
        );
        await queryRunner.manager.save(
          RecordStatusMatch,
          queryRunner.manager.create(RecordStatusMatch, {
            dateRecordStatusMatch: new Date(),
            matchStatus_matchStatusKey: pendingStatus.matchStatusKey,
            match_matchKey: m.matchKey,
          }),
        );
        created.push(m);
      }

      if (byeParKey != null) {
        const byeMatch = await queryRunner.manager.save(
          Match,
          queryRunner.manager.create(Match, {
            roundNumber: nextRoundNumber,
            matchOrder: order,
            isBye: true,
            isWalkover: false,
            isRetired: false,
            winnerParticipationKey: byeParKey,
            tournamentStage_tournamentStageKey: stageKey,
          }),
        );
        await this.upsertPlayerMatchSlot(
          queryRunner.manager,
          byeMatch.matchKey,
          1,
          participationMap.get(byeParKey),
        );
        await queryRunner.manager.save(
          RecordStatusMatch,
          queryRunner.manager.create(RecordStatusMatch, {
            dateRecordStatusMatch: new Date(),
            matchStatus_matchStatusKey: byeStatus.matchStatusKey,
            match_matchKey: byeMatch.matchKey,
          }),
        );
        created.push(byeMatch);
      }

      await queryRunner.commitTransaction();
      if (this.notificationsService) {
        const createdIds = created
          .filter((m) => !m.isBye)
          .map((m) => m.matchKey);
        if (createdIds.length > 0) {
          void this.notifyStageMatchesAssigned(
            tourKey,
            [stageKey],
            tournament.tourName,
            createdIds,
          ).catch(() => undefined);
        }
      }
      return { roundNumber: nextRoundNumber, matchesCount: created.length };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al generar la siguiente ronda Suiza');
    } finally {
      await queryRunner.release();
    }
  }

  private async notifyStageMatchesAssigned(
    tourKey: number,
    stageKeys: number[],
    knownTourName?: string,
    onlyMatchKeys?: number[],
  ): Promise<void> {
    if (!this.notificationsService || stageKeys.length === 0) return;
    try {
      const tourName =
        knownTourName ??
        (
          await this.dataSource.manager.findOne(Tournament, {
            where: { tourKey },
          })
        )?.tourName ??
        `Torneo #${tourKey}`;

      const whereClause =
        onlyMatchKeys && onlyMatchKeys.length > 0
          ? { matchKey: In(onlyMatchKeys) }
          : { tournamentStage_tournamentStageKey: In(stageKeys) };

      const matches = await this.dataSource.manager.find(Match, {
        where: whereClause,
        relations: {
          playerMatches: {
            player: true,
            double: { playerDoubles: { player: true } },
          },
          recordStatusMatches: { matchStatus: true },
        },
      });

      const matchesByPlayer = new Map<
        number,
        Array<{ matchKey: number; label: string | null }>
      >();

      for (const m of matches) {
        if (m.isBye) continue;
        const status = latestMatchStatusName(m.recordStatusMatches);
        if (TERMINAL_MATCH_STATUSES.has(status)) continue;

        const pms = m.playerMatches ?? [];
        const pm1 = pms.find((pm) => pm.slotNumber === 1);
        const pm2 = pms.find((pm) => pm.slotNumber === 2);
        const label =
          pm1 && pm2
            ? `${formatPlayerMatchLabel(pm1)} vs ${formatPlayerMatchLabel(pm2)}`
            : null;

        const playerKeys = [
          ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
        ];
        for (const pk of playerKeys) {
          const list = matchesByPlayer.get(pk) ?? [];
          list.push({ matchKey: m.matchKey, label });
          matchesByPlayer.set(pk, list);
        }
      }

      for (const [playerKey, playerMatches] of matchesByPlayer.entries()) {
        if (playerMatches.length === 1) {
          await this.notificationsService.notifyMatchAssignedOrUpdated({
            recipientPlayerKeys: [playerKey],
            tourKey,
            tourName,
            matchKey: playerMatches[0].matchKey,
            matchLabel: playerMatches[0].label,
            isScheduleChange: false,
          });
        } else if (playerMatches.length > 1) {
          await this.notificationsService.notifyMatchAssignedOrUpdated({
            recipientPlayerKeys: [playerKey],
            tourKey,
            tourName,
            matchCount: playerMatches.length,
            isScheduleChange: false,
          });
        }
      }
    } catch {
      // Fire-and-forget: never disrupt committed stage transitions
    }
  }
}
