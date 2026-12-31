import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { TournamentStageLink } from '../entities/tournament-stage-link.entity';
import { StageParticipation } from '../entities/stage-participation';
import { Participation } from '../entities/participation.entity';
import { Match } from '../entities/match.entity';
import { PlayerMatch } from '../entities/player-match.entity';
import { RecordStatusMatch } from '../entities/record-status-match.entity';
import { StageEngineService } from './stage-engine.service';
import { PlayerStatsSyncService } from '../../shared/services/player-stats-sync.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { computeTopologicalLevels, wouldCreateCycle } from '../utils/dag-validator.util';
import {
  DEFAULT_STAGE_CONFIG,
  TERMINAL_MATCH_STATUSES,
  type DeleteStageResponseDto,
  type StageConfig,
} from '../interfaces/tournament.interfaces';
import {
  extractPlayerKeysFromPlayerMatch,
  formatParticipationLabel,
  formatPlayerMatchLabel,
  latestMatchStatusName,
} from '../utils/tournament-helpers.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import type {
  AssignStageParticipantsDto,
  CreateManualMatchDto,
  CreateStageDto,
  CreateStageLinkDto,
  UpdateManualMatchDto,
  UpdateStageDto,
} from '../dto/stage.dto';

const ALLOWED_STAGE_CONFIG_KEYS = new Set<keyof StageConfig>([
  'groupCount',
  'roundsPerPair',
  'advanceCount',
  'bestRunnersUpCount',
  'hasThirdPlaceMatch',
  'includeConsolation',
  'doublesSeedingMode',
  'pointsWin',
  'pointsLoss',
  'pointsWalkoverWin',
  'pointsWalkoverLoss',
  'pointsDraw',
  'tiebreakers',
]);

export function sanitizeStageConfig(
  raw?: Record<string, any> | null,
): Required<StageConfig> {
  const clean: Record<string, any> = { ...DEFAULT_STAGE_CONFIG };
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      if (ALLOWED_STAGE_CONFIG_KEYS.has(k as keyof StageConfig) && v !== undefined) {
        clean[k] = v;
      }
    }
  }
  return clean as Required<StageConfig>;
}

@Injectable()
export class StagesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stageEngineService: StageEngineService,
    @Optional()
    private readonly playerStatsSyncService?: PlayerStatsSyncService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async getTournamentGraph(tourKey: number) {
    const tournament = await this.dataSource.manager.findOne(Tournament, {
      where: { tourKey },
    });
    if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

    const stages = await this.dataSource.manager.find(TournamentStage, {
      where: { tournament_tourKey: tourKey },
      relations: {
        StageParticipations: {
          Participation: {
            player: { playerTennisCategories: true },
            double: { playerDoubles: { player: { playerTennisCategories: true } } },
          },
        },
        matches: {
          sets: true,
          playerMatches: {
            player: true,
            double: { playerDoubles: { player: true } },
          },
          recordStatusMatches: { matchStatus: true },
          pitchMatches: { pitch: true },
        },
      },
      order: { stageOrder: 'ASC', tournamentStageKey: 'ASC' },
    });

    const participations = await this.dataSource.manager.find(Participation, {
      where: { tournament_tourKey: tourKey },
      relations: {
        player: true,
        double: { playerDoubles: { player: true } },
      },
    });
    const parLabelMap = new Map<number, string>();
    const entityToParMap = new Map<string, number>();
    for (const p of participations) {
      parLabelMap.set(p.partKey, formatParticipationLabel(p));
      const ek = p.player_profileKey != null ? `P-${p.player_profileKey}` : `D-${p.double_doubleKey}`;
      entityToParMap.set(ek, p.partKey);
    }

    const stageIds = stages.map((s) => s.tournamentStageKey);
    const links =
      stageIds.length > 0
        ? await this.dataSource.manager.find(TournamentStageLink, {
            where: [
              { sourceStageKey: In(stageIds) },
              { targetStageKey: In(stageIds) },
            ],
            order: { stageLinkKey: 'ASC' },
          })
        : [];

    const rootStageIds = stages
      .filter((s) => s.tournamentStage_tournamentStageKey == null)
      .map((s) => s.tournamentStageKey);
    const topoLevels = computeTopologicalLevels(rootStageIds, links);

    const mappedStages = stages.map((s) => {
      const seedByPar = new Map<number, number | null>();
      const entryByPar = new Map<number, string>();
      const spList = (s.StageParticipations ?? []).map((sp) => {
        seedByPar.set(sp.Participation_parKey, sp.seedNumber);
        entryByPar.set(sp.Participation_parKey, sp.entryType);
        return {
          stageParticipationKey: sp.stageParticipationKey,
          participationKey: sp.Participation_parKey,
          label: parLabelMap.get(sp.Participation_parKey) ?? `#${sp.Participation_parKey}`,
          seedNumber: sp.seedNumber,
          entryType: sp.entryType,
          manualSlot: sp.manualSlot,
          manualTiebreakRank: sp.manualTiebreakRank,
        };
      });

      const matches = [...(s.matches ?? [])]
        .sort((a, b) => a.roundNumber - b.roundNumber || a.matchOrder - b.matchOrder || a.matchKey - b.matchKey)
        .map((m) => {
          const slots = [1, 2].map((slotNumber) => {
            const pm = (m.playerMatches ?? []).find((x) => x.slotNumber === slotNumber);
            if (!pm) {
              return {
                slotNumber: slotNumber as 1 | 2,
                participationKey: null,
                label: m.isBye && slotNumber === 2 ? 'BYE' : 'Por definir',
                seedNumber: null,
                entryType: null,
              };
            }
            const ek = pm.player_profileKey != null ? `P-${pm.player_profileKey}` : `D-${pm.double_doubleKey}`;
            const pk = entityToParMap.get(ek) ?? null;
            const fallbackLabel = pm.player
              ? `${pm.player.firstName} ${pm.player.firstLastname}`.trim()
              : (pm.double?.playerDoubles ?? [])
                  .map((pd) => `${pd.player.firstName} ${pd.player.firstLastname}`.trim())
                  .sort()
                  .join(' / ');
            return {
              slotNumber: slotNumber as 1 | 2,
              participationKey: pk,
              label: (pk != null ? parLabelMap.get(pk) : fallbackLabel) || 'Por definir',
              seedNumber: pk != null ? (seedByPar.get(pk) ?? null) : null,
              entryType: pk != null ? (entryByPar.get(pk) ?? null) : null,
            };
          });

          const sets = [...(m.sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
          const latestPitchMatch = [...(m.pitchMatches ?? [])].sort(
            (a, b) =>
              new Date(b.datePitchMatch).getTime() - new Date(a.datePitchMatch).getTime(),
          )[0];
          const scheduledAt = latestPitchMatch?.datePitchMatch
            ? new Date(latestPitchMatch.datePitchMatch).toISOString()
            : null;
          const pitch = latestPitchMatch?.pitch;
          const pitchName = pitch
            ? (pitch.description?.trim() || `Cancha ${pitch.pitchNumber}`)
            : null;
          return {
            matchKey: m.matchKey,
            stageKey: m.tournamentStage_tournamentStageKey,
            roundNumber: m.roundNumber,
            matchOrder: m.matchOrder,
            isBye: m.isBye,
            isWalkover: m.isWalkover,
            isRetired: m.isRetired,
            status: latestMatchStatusName(m.recordStatusMatches),
            scheduledAt,
            pitchName,
            nextWinnerMatchKey: m.nextWinnerMatchKey,
            nextWinnerSlot: m.nextWinnerSlot,
            nextLoserMatchKey: m.nextLoserMatchKey,
            nextLoserSlot: m.nextLoserSlot,
            winnerParticipationKey: m.winnerParticipationKey,
            slots,
            sets: sets.map((st) => ({
              setKey: st.setKey,
              setNumber: st.setNumber,
              gamesPlayerOne: st.gamesPlayerOne,
              gamesPlayerTwo: st.gamesPlayerTwo,
              tieBreak: Boolean(st.tieBreak),
              tiePlayerOne: st.tiePlayerOne,
              tiePlayerTwo: st.tiePlayerTwo,
              superTieBreak: Boolean(st.superTieBreak),
            })),
          };
        });

      return {
        tournamentStageKey: s.tournamentStageKey,
        stageName: s.stageName,
        tournamentStageType: s.tournamentStageType,
        stageOrder: s.stageOrder,
        format: s.format,
        controlMode: s.controlMode,
        status: s.status,
        stageConfig: sanitizeStageConfig(s.stageConfig),
        tournament_tourKey: s.tournament_tourKey,
        parentStageKey: s.tournamentStage_tournamentStageKey,
        topologicalLevel: topoLevels.get(s.tournamentStageKey) ?? 0,
        participants: spList,
        matches,
      };
    });

    return {
      stages: mappedStages,
      links: links.map((l) => ({
        stageLinkKey: l.stageLinkKey,
        sourceStageKey: l.sourceStageKey,
        targetStageKey: l.targetStageKey,
        linkType: l.linkType,
        linkRule: l.linkRule ?? {},
      })),
    };
  }

  async createStage(tourKey: number, dto: CreateStageDto) {
    try {
      const tournament = await this.dataSource.manager.findOne(Tournament, {
        where: { tourKey },
      });
      if (!tournament) throw new NotFoundException(`Torneo #${tourKey} no encontrado`);

      if (dto.parentStageKey != null) {
        const parent = await this.dataSource.manager.findOne(TournamentStage, {
          where: { tournamentStageKey: dto.parentStageKey, tournament_tourKey: tourKey },
        });
        if (!parent) {
          throw new NotFoundException(`Fase padre #${dto.parentStageKey} no encontrada`);
        }
      }

      const stage = await this.dataSource.manager.save(
        TournamentStage,
        this.dataSource.manager.create(TournamentStage, {
          stageName: dto.stageName.trim(),
          tournamentStageType: dto.tournamentStageType?.trim() || dto.format,
          stageOrder: dto.stageOrder ?? 1,
          format: dto.format,
          controlMode: dto.controlMode ?? 'AUTO',
          status: 'DRAFT',
          stageConfig: sanitizeStageConfig(dto.stageConfig),
          tournament_tourKey: tourKey,
          tournamentStage_tournamentStageKey: dto.parentStageKey ?? null,
        }),
      );

      return stage;
    } catch (error) {
      mapPgError(error, 'Error al crear la fase');
    }
  }

  async updateStage(tourKey: number, stageKey: number, dto: UpdateStageDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      if (dto.stageName !== undefined) stage.stageName = dto.stageName.trim();
      if (dto.tournamentStageType !== undefined) {
        stage.tournamentStageType = dto.tournamentStageType.trim();
      }
      if (dto.stageOrder !== undefined) stage.stageOrder = dto.stageOrder;
      if (dto.format !== undefined) stage.format = dto.format;
      if (dto.controlMode !== undefined) stage.controlMode = dto.controlMode;
      if (dto.status !== undefined) stage.status = dto.status;
      if (dto.stageConfig !== undefined) {
        const baseClean = sanitizeStageConfig(stage.stageConfig);
        const incomingClean = sanitizeStageConfig({
          ...baseClean,
          ...dto.stageConfig,
        });
        stage.stageConfig = incomingClean;
      }

      const saved = await queryRunner.manager.save(TournamentStage, stage);
      if (dto.stageConfig !== undefined) {
        await queryRunner.manager.update(
          TournamentStage,
          { tournamentStage_tournamentStageKey: stageKey, tournament_tourKey: tourKey },
          { stageConfig: stage.stageConfig },
        );
      }

      await queryRunner.commitTransaction();
      return saved;
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      if (error instanceof NotFoundException) throw error;
      mapPgError(error, 'Error al actualizar la fase');
    } finally {
      await queryRunner.release();
    }
  }

  async deleteStage(tourKey: number, stageKey: number): Promise<DeleteStageResponseDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
        relations: { SubStages: true },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      const allTourStages = await queryRunner.manager.find(TournamentStage, {
        where: { tournament_tourKey: tourKey },
      });
      const idSet = new Set<number>([stageKey]);
      for (const s of stage.SubStages ?? []) {
        idSet.add(s.tournamentStageKey);
      }
      let added = true;
      while (added) {
        added = false;
        for (const s of allTourStages ?? []) {
          if (
            s.tournamentStage_tournamentStageKey != null &&
            idSet.has(s.tournamentStage_tournamentStageKey) &&
            !idSet.has(s.tournamentStageKey)
          ) {
            idSet.add(s.tournamentStageKey);
            added = true;
          }
        }
      }

      const ids = Array.from(idSet);
      const deletedSubStagesCount = Math.max(0, ids.length - 1);

      const [matches, links] = await Promise.all([
        queryRunner.manager.find(Match, {
          where: { tournamentStage_tournamentStageKey: In(ids) },
        }),
        queryRunner.manager.find(TournamentStageLink, {
          where: [{ sourceStageKey: In(ids) }, { targetStageKey: In(ids) }],
        }),
      ]);

      const deletedMatchesCount = (matches ?? []).length;
      const deletedLinksCount = new Set((links ?? []).map((l) => l.stageLinkKey)).size;

      const affectedPlayerKeys =
        this.playerStatsSyncService && deletedMatchesCount > 0
          ? await this.playerStatsSyncService.extractMatchPlayerKeys(
              queryRunner.manager,
              (matches ?? []).map((m) => m.matchKey),
            )
          : [];

      await queryRunner.manager.delete(TournamentStage, { tournamentStageKey: stageKey });

      if (this.playerStatsSyncService && affectedPlayerKeys.length > 0) {
        await this.playerStatsSyncService.syncPlayersStatsWithManager(
          queryRunner.manager,
          affectedPlayerKeys,
        );
      }

      await queryRunner.commitTransaction();

      return {
        message: `Fase #${stageKey} eliminada exitosamente`,
        deletedStageKey: stageKey,
        deletedSubStagesCount,
        deletedMatchesCount,
        deletedLinksCount,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al eliminar la fase');
    } finally {
      await queryRunner.release();
    }
  }

  async createLink(tourKey: number, dto: CreateStageLinkDto) {
    const [src, dst] = await Promise.all([
      this.dataSource.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: dto.sourceStageKey, tournament_tourKey: tourKey },
      }),
      this.dataSource.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: dto.targetStageKey, tournament_tourKey: tourKey },
      }),
    ]);
    if (!src || !dst) {
      throw new BadRequestException(
        'Ambas fases del enlace deben existir y pertenecer al mismo torneo.',
      );
    }

    const stages = await this.dataSource.manager.find(TournamentStage, {
      where: { tournament_tourKey: tourKey },
    });
    const stageIds = stages.map((s) => s.tournamentStageKey);
    const existingLinks =
      stageIds.length > 0
        ? await this.dataSource.manager.find(TournamentStageLink, {
            where: [{ sourceStageKey: In(stageIds) }, { targetStageKey: In(stageIds) }],
          })
        : [];

    if (wouldCreateCycle(existingLinks, dto.sourceStageKey, dto.targetStageKey)) {
      throw new BadRequestException(
        'El enlace introduce un ciclo en el grafo de fases (DAG).',
      );
    }

    try {
      return await this.dataSource.manager.save(
        TournamentStageLink,
        this.dataSource.manager.create(TournamentStageLink, {
          sourceStageKey: dto.sourceStageKey,
          targetStageKey: dto.targetStageKey,
          linkType: dto.linkType ?? 'QUALIFIERS',
          linkRule: dto.linkRule ?? {},
        }),
      );
    } catch (error) {
      mapPgError(error, 'Error al crear el enlace entre fases');
    }
  }

  async deleteLink(tourKey: number, linkKey: number) {
    const link = await this.dataSource.manager.findOne(TournamentStageLink, {
      where: { stageLinkKey: linkKey },
      relations: { sourceStage: true },
    });
    if (!link || link.sourceStage?.tournament_tourKey !== tourKey) {
      throw new NotFoundException(`Enlace #${linkKey} no encontrado`);
    }
    await this.dataSource.manager.delete(TournamentStageLink, { stageLinkKey: linkKey });
    return { message: `Enlace #${linkKey} eliminado` };
  }

  async assignParticipants(
    tourKey: number,
    stageKey: number,
    dto: AssignStageParticipantsDto,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      const saved: StageParticipation[] = [];
      for (const item of dto.participants) {
        const par = await queryRunner.manager.findOne(Participation, {
          where: { partKey: item.participationKey, tournament_tourKey: tourKey },
        });
        if (!par) {
          throw new BadRequestException(
            `La inscripción #${item.participationKey} no pertenece al torneo #${tourKey}.`,
          );
        }

        const existing = await queryRunner.manager.findOne(StageParticipation, {
          where: {
            TournamentStage_tournamentStageKey: stageKey,
            Participation_parKey: item.participationKey,
          },
        });
        if (existing) {
          if (item.seedNumber !== undefined) existing.seedNumber = item.seedNumber;
          if (item.entryType !== undefined) existing.entryType = item.entryType;
          if (item.manualSlot !== undefined) existing.manualSlot = item.manualSlot;
          saved.push(await queryRunner.manager.save(StageParticipation, existing));
        } else {
          saved.push(
            await queryRunner.manager.save(
              StageParticipation,
              queryRunner.manager.create(StageParticipation, {
                TournamentStage_tournamentStageKey: stageKey,
                Participation_parKey: item.participationKey,
                seedNumber: item.seedNumber ?? null,
                entryType: item.entryType ?? 'MANUAL',
                manualSlot: item.manualSlot ?? null,
              }),
            ),
          );
        }
      }

      await queryRunner.commitTransaction();
      return saved;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al asignar participantes a la fase');
    } finally {
      await queryRunner.release();
    }
  }

  async removeParticipant(tourKey: number, stageKey: number, parKey: number) {
    const stage = await this.dataSource.manager.findOne(TournamentStage, {
      where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
    });
    if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

    const deleted = await this.dataSource.manager.delete(StageParticipation, {
      TournamentStage_tournamentStageKey: stageKey,
      Participation_parKey: parKey,
    });
    if (!deleted.affected) {
      throw new NotFoundException('El participante no está asignado en esta fase.');
    }
    return { message: `Participante #${parKey} retirado de la fase #${stageKey}` };
  }

  async createManualMatch(tourKey: number, stageKey: number, dto: CreateManualMatchDto) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const stage = await queryRunner.manager.findOne(TournamentStage, {
        where: { tournamentStageKey: stageKey, tournament_tourKey: tourKey },
      });
      if (!stage) throw new NotFoundException(`Fase #${stageKey} no encontrada`);

      if (
        dto.slot1ParticipationKey &&
        dto.slot2ParticipationKey &&
        dto.slot1ParticipationKey === dto.slot2ParticipationKey
      ) {
        throw new BadRequestException(
          'Los slots 1 y 2 de un partido no pueden tener la misma inscripción.',
        );
      }

      for (const [label, targetKey] of [
        ['nextWinnerMatchKey', dto.nextWinnerMatchKey],
        ['nextLoserMatchKey', dto.nextLoserMatchKey],
      ] as Array<[string, number | null | undefined]>) {
        if (!targetKey) continue;
        const target = await queryRunner.manager.findOne(Match, {
          where: { matchKey: targetKey },
          relations: { tournamentStage: true },
        });
        if (!target || target.tournamentStage?.tournament_tourKey !== tourKey) {
          throw new BadRequestException(
            `${label} (#${targetKey}) debe existir y pertenecer al torneo #${tourKey}.`,
          );
        }
      }

      const savedMatch = await queryRunner.manager.save(
        Match,
        queryRunner.manager.create(Match, {
          roundNumber: dto.roundNumber ?? 1,
          matchOrder: dto.matchOrder ?? 1,
          isBye: Boolean(dto.isBye),
          isWalkover: false,
          isRetired: false,
          nextWinnerMatchKey: dto.nextWinnerMatchKey ?? null,
          nextWinnerSlot: dto.nextWinnerSlot ?? null,
          nextLoserMatchKey: dto.nextLoserMatchKey ?? null,
          nextLoserSlot: dto.nextLoserSlot ?? null,
          tournamentStage_tournamentStageKey: stageKey,
        }),
      );

      for (const [slotNumber, parKey] of [
        [1, dto.slot1ParticipationKey],
        [2, dto.slot2ParticipationKey],
      ] as Array<[1 | 2, number | null | undefined]>) {
        if (!parKey) continue;
        const par = await queryRunner.manager.findOne(Participation, {
          where: { partKey: parKey, tournament_tourKey: tourKey },
        });
        if (!par) {
          throw new BadRequestException(
            `La inscripción #${parKey} no pertenece al torneo #${tourKey}.`,
          );
        }
        await queryRunner.manager.save(
          PlayerMatch,
          queryRunner.manager.create(PlayerMatch, {
            matchDate: new Date(),
            slotNumber,
            match_matchKey: savedMatch.matchKey,
            player_profileKey: par.player_profileKey,
            double_doubleKey: par.double_doubleKey,
          }),
        );
      }

      const status = await this.stageEngineService.resolveMatchStatus(
        queryRunner.manager,
        dto.isBye ? 'BYE' : 'PENDING',
      );
      await queryRunner.manager.save(
        RecordStatusMatch,
        queryRunner.manager.create(RecordStatusMatch, {
          dateRecordStatusMatch: new Date(),
          matchStatus_matchStatusKey: status.matchStatusKey,
          match_matchKey: savedMatch.matchKey,
        }),
      );

      await queryRunner.commitTransaction();
      if (this.notificationsService && !savedMatch.isBye) {
        void this.notifyManualMatchPlayers(tourKey, savedMatch.matchKey, false).catch(
          () => undefined,
        );
      }
      return savedMatch;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al crear partido manual');
    } finally {
      await queryRunner.release();
    }
  }

  async updateManualMatch(
    tourKey: number,
    stageKey: number,
    matchKey: number,
    dto: UpdateManualMatchDto,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const match = await queryRunner.manager.findOne(Match, {
        where: { matchKey, tournamentStage_tournamentStageKey: stageKey },
        relations: { tournamentStage: true, recordStatusMatches: { matchStatus: true } },
      });
      if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en esta fase.`);
      }

      const currentStatus = latestMatchStatusName(match.recordStatusMatches);
      if (TERMINAL_MATCH_STATUSES.has(currentStatus) && currentStatus !== 'BYE') {
        throw new ConflictException(
          'No se puede modificar los slots de un partido ya finalizado.',
        );
      }

      if (
        dto.slot1ParticipationKey &&
        dto.slot2ParticipationKey &&
        dto.slot1ParticipationKey === dto.slot2ParticipationKey
      ) {
        throw new BadRequestException(
          'Los slots 1 y 2 de un partido no pueden tener la misma inscripción.',
        );
      }

      for (const [label, targetKey] of [
        ['nextWinnerMatchKey', dto.nextWinnerMatchKey],
        ['nextLoserMatchKey', dto.nextLoserMatchKey],
      ] as Array<[string, number | null | undefined]>) {
        if (targetKey == null) continue;
        if (targetKey === matchKey) {
          throw new BadRequestException(
            `${label} no puede referenciarse al mismo partido (#${matchKey}).`,
          );
        }
        const target = await queryRunner.manager.findOne(Match, {
          where: { matchKey: targetKey },
          relations: { tournamentStage: true },
        });
        if (!target || target.tournamentStage?.tournament_tourKey !== tourKey) {
          throw new BadRequestException(
            `${label} (#${targetKey}) debe existir y pertenecer al torneo #${tourKey}.`,
          );
        }
      }

      if (dto.roundNumber !== undefined) match.roundNumber = dto.roundNumber;
      if (dto.matchOrder !== undefined) match.matchOrder = dto.matchOrder;
      if (dto.isBye !== undefined) match.isBye = dto.isBye;
      if (dto.nextWinnerMatchKey !== undefined) {
        match.nextWinnerMatchKey = dto.nextWinnerMatchKey;
      }
      if (dto.nextWinnerSlot !== undefined) match.nextWinnerSlot = dto.nextWinnerSlot;
      if (dto.nextLoserMatchKey !== undefined) {
        match.nextLoserMatchKey = dto.nextLoserMatchKey;
      }
      if (dto.nextLoserSlot !== undefined) match.nextLoserSlot = dto.nextLoserSlot;

      await queryRunner.manager.save(Match, match);

      const slotsChanged =
        dto.slot1ParticipationKey !== undefined ||
        dto.slot2ParticipationKey !== undefined;

      for (const [slotNumber, parKey] of [
        [1, dto.slot1ParticipationKey],
        [2, dto.slot2ParticipationKey],
      ] as Array<[1 | 2, number | null | undefined]>) {
        if (parKey === undefined) continue;
        await queryRunner.manager.delete(PlayerMatch, {
          match_matchKey: matchKey,
          slotNumber,
        });
        if (parKey === null) continue;

        const par = await queryRunner.manager.findOne(Participation, {
          where: { partKey: parKey, tournament_tourKey: tourKey },
        });
        if (!par) {
          throw new BadRequestException(
            `La inscripción #${parKey} no pertenece al torneo #${tourKey}.`,
          );
        }
        await queryRunner.manager.save(
          PlayerMatch,
          queryRunner.manager.create(PlayerMatch, {
            matchDate: new Date(),
            slotNumber,
            match_matchKey: matchKey,
            player_profileKey: par.player_profileKey,
            double_doubleKey: par.double_doubleKey,
          }),
        );
      }

      await queryRunner.commitTransaction();
      if (
        this.notificationsService &&
        !match.isBye &&
        (slotsChanged || dto.roundNumber !== undefined || dto.matchOrder !== undefined)
      ) {
        void this.notifyManualMatchPlayers(tourKey, match.matchKey, !slotsChanged).catch(
          () => undefined,
        );
      }
      return match;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      mapPgError(error, 'Error al actualizar partido');
    } finally {
      await queryRunner.release();
    }
  }

  private async notifyManualMatchPlayers(
    tourKey: number,
    matchKey: number,
    isScheduleChange: boolean,
  ): Promise<void> {
    if (!this.notificationsService) return;
    try {
      const loaded = await this.dataSource.manager.findOne(Match, {
        where: { matchKey },
        relations: {
          tournamentStage: { Tournament: true },
          playerMatches: {
            player: true,
            double: { playerDoubles: { player: true } },
          },
          pitchMatches: { pitch: true },
        },
      });
      if (!loaded || loaded.isBye) return;
      const pms = loaded.playerMatches ?? [];
      const playerKeys = [
        ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
      ];
      if (playerKeys.length === 0) return;

      const pm1 = pms.find((pm) => pm.slotNumber === 1);
      const pm2 = pms.find((pm) => pm.slotNumber === 2);
      const matchLabel =
        pm1 && pm2
          ? `${formatPlayerMatchLabel(pm1)} vs ${formatPlayerMatchLabel(pm2)}`
          : null;
      const tourName =
        loaded.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`;

      await this.notificationsService.notifyMatchAssignedOrUpdated({
        recipientPlayerKeys: playerKeys,
        tourKey,
        tourName,
        matchKey,
        matchLabel,
        isScheduleChange,
      });
    } catch {
      // Fire-and-forget: never disrupt committed match mutations
    }
  }

  async deleteManualMatch(tourKey: number, stageKey: number, matchKey: number) {
    const match = await this.dataSource.manager.findOne(Match, {
      where: { matchKey, tournamentStage_tournamentStageKey: stageKey },
      relations: { tournamentStage: true, recordStatusMatches: { matchStatus: true } },
    });
    if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
      throw new NotFoundException(`Partido #${matchKey} no encontrado en esta fase.`);
    }
    const status = latestMatchStatusName(match.recordStatusMatches);
    if (TERMINAL_MATCH_STATUSES.has(status) && status !== 'BYE') {
      throw new ConflictException('No se puede eliminar un partido ya finalizado.');
    }
    await this.dataSource.manager.delete(Match, { matchKey });
    return { message: `Partido #${matchKey} eliminado` };
  }
}
