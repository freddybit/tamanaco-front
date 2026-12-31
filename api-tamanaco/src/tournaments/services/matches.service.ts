import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { Match } from '../entities/match.entity';
import { Set as MatchSet } from '../entities/set.entity';
import { Participation } from '../entities/participation.entity';
import { RecordStatusMatch } from '../entities/record-status-match.entity';
import {
  MatchResultProposal,
  type MatchProposalResolutionSource,
} from '../entities/match-result-proposal.entity';
import { StageEngineService } from './stage-engine.service';
import { ProgressionService } from './progression.service';
import { PlayerStatsSyncService } from '../../shared/services/player-stats-sync.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import {
  extractPlayerKeysFromPlayerMatch,
  formatMatchScoreSummary,
  formatPlayerMatchLabel,
} from '../utils/tournament-helpers.util';
import { mapPgError } from '../../payments/utils/pg-error.util';
import type {
  RecordMatchResultDto,
  SetScoreInputDto,
  UpdateMatchStatusDto,
} from '../dto/match-result.dto';

@Injectable()
export class MatchesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stageEngineService: StageEngineService,
    private readonly progressionService: ProgressionService,
    @Optional()
    private readonly playerStatsSyncService?: PlayerStatsSyncService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  determineWinnerFromSets(
    sets: NonNullable<RecordMatchResultDto['sets']>,
  ): 1 | 2 {
    if (sets.length === 0) {
      throw new BadRequestException(
        'Debes registrar al menos un set para finalizar el partido normalmente.',
      );
    }

    const seenNumbers = new Set<number>();
    let setsWon1 = 0;
    let setsWon2 = 0;

    for (const s of sets) {
      if (seenNumbers.has(s.setNumber)) {
        throw new BadRequestException(`El número de set ${s.setNumber} está duplicado.`);
      }
      seenNumbers.add(s.setNumber);

      if (s.tieBreak || s.superTieBreak) {
        if (s.tiePlayerOne == null || s.tiePlayerTwo == null) {
          throw new BadRequestException(
            `Debes indicar tiePlayerOne y tiePlayerTwo en el set ${s.setNumber} con tie-break.`,
          );
        }
        if (s.tiePlayerOne < 0 || s.tiePlayerTwo < 0) {
          throw new BadRequestException(
            `Los puntos de tie-break del set ${s.setNumber} deben ser >= 0.`,
          );
        }
      }

      if (s.gamesPlayerOne > s.gamesPlayerTwo) {
        setsWon1 += 1;
      } else if (s.gamesPlayerTwo > s.gamesPlayerOne) {
        setsWon2 += 1;
      } else if (s.tieBreak || s.superTieBreak) {
        const t1 = s.tiePlayerOne!;
        const t2 = s.tiePlayerTwo!;
        if (t1 === t2) {
          throw new BadRequestException(
            `El tie-break del set ${s.setNumber} no puede terminar empatado.`,
          );
        }
        if (t1 > t2) setsWon1 += 1;
        else setsWon2 += 1;
      } else {
        throw new BadRequestException(
          `El set ${s.setNumber} no puede terminar empatado sin tie-break.`,
        );
      }
    }

    if (setsWon1 === setsWon2) {
      throw new BadRequestException(
        'El partido no puede finalizar empatado en sets ganados.',
      );
    }
    return setsWon1 > setsWon2 ? 1 : 2;
  }

  validateResultPayload(dto: RecordMatchResultDto): {
    sets: SetScoreInputDto[];
    winnerSlot: 1 | 2;
  } {
    const sets = dto.sets ?? [];
    if (dto.status === 'COMPLETED') {
      const winnerSlot = this.determineWinnerFromSets(sets);
      return { sets, winnerSlot };
    }
    if (!dto.winnerSlot || (dto.winnerSlot !== 1 && dto.winnerSlot !== 2)) {
      throw new BadRequestException(
        `Debes indicar winnerSlot (1 o 2) para un partido ${dto.status}.`,
      );
    }
    // Validate optional partial sets in RETIRED if provided
    if (sets.length > 0 && dto.status === 'RETIRED') {
      const seenNumbers = new Set<number>();
      for (const s of sets) {
        if (seenNumbers.has(s.setNumber)) {
          throw new BadRequestException(`El número de set ${s.setNumber} está duplicado.`);
        }
        seenNumbers.add(s.setNumber);
        if (s.tieBreak || s.superTieBreak) {
          if (s.tiePlayerOne == null || s.tiePlayerTwo == null) {
            throw new BadRequestException(
              `Debes indicar tiePlayerOne y tiePlayerTwo en el set ${s.setNumber} con tie-break.`,
            );
          }
          if (s.tiePlayerOne < 0 || s.tiePlayerTwo < 0) {
            throw new BadRequestException(
              `Los puntos de tie-break del set ${s.setNumber} deben ser >= 0.`,
            );
          }
        }
      }
    }
    return {
      sets: dto.status === 'WALKOVER' ? [] : sets,
      winnerSlot: dto.winnerSlot,
    };
  }

  async closeActiveProposalsWithManager(
    manager: EntityManager,
    matchKey: number,
    actorProfileKey: number | null,
    source: MatchProposalResolutionSource,
    adminNote?: string | null,
  ): Promise<void> {
    const now = new Date();
    await manager.update(
      MatchResultProposal,
      {
        Match_matchKey: matchKey,
        status: In(['PENDING_CONFIRMATION', 'DISPUTED']),
      },
      {
        status: 'RESOLVED_BY_ADMIN',
        resolutionSource: source,
        resolvedByProfileKey: actorProfileKey,
        resolvedAt: now,
        adminNote: adminNote?.trim() || null,
        updatedAt: now,
      },
    );
  }

  async recordResultWithManager(
    manager: EntityManager,
    tourKey: number,
    matchKey: number,
    dto: RecordMatchResultDto,
  ) {
    const match = await manager.findOne(Match, {
      where: { matchKey },
      relations: {
        tournamentStage: true,
        playerMatches: true,
        sets: true,
        recordStatusMatches: { matchStatus: true },
      },
    });
    if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
      throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
    }
    if (match.isBye) {
      throw new BadRequestException(
        'No se puede registrar un resultado manual en un partido BYE.',
      );
    }

    const pm1 = (match.playerMatches ?? []).find((pm) => pm.slotNumber === 1);
    const pm2 = (match.playerMatches ?? []).find((pm) => pm.slotNumber === 2);
    if (!pm1 || !pm2) {
      throw new BadRequestException(
        'El partido debe tener ambos participantes asignados (slot 1 y slot 2) para registrar resultado.',
      );
    }

    const resolveParKey = async (pm: typeof pm1): Promise<number> => {
      const found = await manager.findOne(Participation, {
        where:
          pm.player_profileKey != null
            ? { tournament_tourKey: tourKey, player_profileKey: pm.player_profileKey }
            : { tournament_tourKey: tourKey, double_doubleKey: pm.double_doubleKey! },
      });
      if (!found) {
        throw new BadRequestException(
          'No se encontró la inscripción correspondiente al participante del partido.',
        );
      }
      return found.partKey;
    };

    const [par1Key, par2Key] = await Promise.all([
      resolveParKey(pm1),
      resolveParKey(pm2),
    ]);

    const { sets, winnerSlot } = this.validateResultPayload(dto);
    const winnerParKey = winnerSlot === 1 ? par1Key : par2Key;
    const loserParKey = winnerSlot === 1 ? par2Key : par1Key;

    // Propagate first so a 409 on downstream played match aborts cleanly before altering sets
    const affectedMatches = await this.progressionService.propagateOutcome(
      manager,
      match,
      winnerParKey,
      loserParKey,
    );

    // Replace sets
    await manager.delete(MatchSet, { match_matchKey: matchKey });
    const savedSets: MatchSet[] = [];
    for (const s of sets) {
      savedSets.push(
        await manager.save(
          MatchSet,
          manager.create(MatchSet, {
            setNumber: s.setNumber,
            gamesPlayerOne: s.gamesPlayerOne,
            gamesPlayerTwo: s.gamesPlayerTwo,
            tieBreak: Boolean(s.tieBreak),
            tiePlayerOne: s.tieBreak || s.superTieBreak ? (s.tiePlayerOne ?? 0) : null,
            tiePlayerTwo: s.tieBreak || s.superTieBreak ? (s.tiePlayerTwo ?? 0) : null,
            superTieBreak: Boolean(s.superTieBreak),
            match_matchKey: matchKey,
          }),
        ),
      );
    }

    match.winnerParticipationKey = winnerParKey;
    match.isWalkover = dto.status === 'WALKOVER';
    match.isRetired = dto.status === 'RETIRED';
    await manager.update(
      Match,
      { matchKey },
      {
        winnerParticipationKey: match.winnerParticipationKey,
        isWalkover: match.isWalkover,
        isRetired: match.isRetired,
      },
    );

    const statusRow = await this.stageEngineService.resolveMatchStatus(
      manager,
      dto.status,
    );
    await manager.save(
      RecordStatusMatch,
      manager.create(RecordStatusMatch, {
        dateRecordStatusMatch: new Date(),
        matchStatus_matchStatusKey: statusRow.matchStatusKey,
        match_matchKey: matchKey,
      }),
    );

    if (this.playerStatsSyncService) {
      const affectedPlayerKeys =
        await this.playerStatsSyncService.extractMatchPlayerKeys(manager, [
          matchKey,
        ]);
      if (affectedPlayerKeys.length > 0) {
        await this.playerStatsSyncService.syncPlayersStatsWithManager(
          manager,
          affectedPlayerKeys,
        );
      }
    }

    return {
      matchKey: match.matchKey,
      stageKey: match.tournamentStage_tournamentStageKey,
      status: dto.status,
      winnerParticipationKey: winnerParKey,
      isWalkover: match.isWalkover,
      isRetired: match.isRetired,
      sets: savedSets,
      affectedMatches,
    };
  }

  async recordResult(
    tourKey: number,
    matchKey: number,
    dto: RecordMatchResultDto,
    actor?: AuthUserDto,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const lockedMatch = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedMatch) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }

      const result = await this.recordResultWithManager(
        queryRunner.manager,
        tourKey,
        matchKey,
        dto,
      );

      // Admin supremacy: close any active proposal/dispute automatically
      await this.closeActiveProposalsWithManager(
        queryRunner.manager,
        matchKey,
        actor?.profileKey ?? null,
        'DIRECT_OVERRIDE',
      );

      await queryRunner.commitTransaction();
      if (this.notificationsService) {
        void this.notifyOfficialResultAndPropagated(
          tourKey,
          matchKey,
          dto,
          result.affectedMatches ?? [],
        ).catch(() => undefined);
      }
      return result;
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al registrar el resultado del partido');
    } finally {
      await queryRunner.release();
    }
  }

  private async notifyOfficialResultAndPropagated(
    tourKey: number,
    matchKey: number,
    dto: RecordMatchResultDto,
    affectedMatchKeys: number[],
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
        },
      });
      if (loaded) {
        const pms = loaded.playerMatches ?? [];
        const pm1 = pms.find((pm) => pm.slotNumber === 1);
        const pm2 = pms.find((pm) => pm.slotNumber === 2);
        const playerKeys = [
          ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
        ];
        const tourName =
          loaded.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`;

        if (playerKeys.length > 0) {
          await this.notificationsService.notifyMatchResultOfficial({
            recipientPlayerKeys: playerKeys,
            tourKey,
            tourName,
            matchKey,
            slot1Label: formatPlayerMatchLabel(pm1),
            slot2Label: formatPlayerMatchLabel(pm2),
            scoreSummary: formatMatchScoreSummary(dto.status, dto.sets),
          });
        }
      }

      for (const nextMatchKey of [...new Set(affectedMatchKeys)]) {
        const nextMatch = await this.dataSource.manager.findOne(Match, {
          where: { matchKey: nextMatchKey },
          relations: {
            tournamentStage: { Tournament: true },
            playerMatches: {
              player: true,
              double: { playerDoubles: { player: true } },
            },
          },
        });
        if (!nextMatch || nextMatch.isBye) continue;
        const pms = nextMatch.playerMatches ?? [];
        const nextPlayerKeys = [
          ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
        ];
        if (nextPlayerKeys.length === 0) continue;
        const pm1 = pms.find((pm) => pm.slotNumber === 1);
        const pm2 = pms.find((pm) => pm.slotNumber === 2);
        await this.notificationsService.notifyMatchAssignedOrUpdated({
          recipientPlayerKeys: nextPlayerKeys,
          tourKey,
          tourName:
            nextMatch.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`,
          matchKey: nextMatchKey,
          matchLabel:
            pm1 && pm2
              ? `${formatPlayerMatchLabel(pm1)} vs ${formatPlayerMatchLabel(pm2)}`
              : null,
          isScheduleChange: false,
        });
      }
    } catch {
      // Fire-and-forget: never disrupt committed match results
    }
  }

  async updateStatus(
    tourKey: number,
    matchKey: number,
    dto: UpdateMatchStatusDto,
    actor?: AuthUserDto,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const locked = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }

      const match = await queryRunner.manager.findOne(Match, {
        where: { matchKey },
        relations: {
          tournamentStage: true,
          recordStatusMatches: { matchStatus: true },
        },
      });
      if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
        throw new NotFoundException(`Partido #${matchKey} no encontrado en el torneo #${tourKey}`);
      }
      if (match.isBye) {
        throw new BadRequestException(
          'No se puede modificar el estado de un partido BYE.',
        );
      }

      if (dto.status === 'PENDING' || dto.status === 'CANCELLED') {
        if (match.winnerParticipationKey != null) {
          await this.progressionService.clearPropagatedSlots(queryRunner.manager, match);
        }
        await queryRunner.manager.delete(MatchSet, { match_matchKey: matchKey });
        match.winnerParticipationKey = null;
        match.isWalkover = false;
        match.isRetired = false;
        await queryRunner.manager.update(
          Match,
          { matchKey },
          {
            winnerParticipationKey: null,
            isWalkover: false,
            isRetired: false,
          },
        );
      }

      if (dto.status === 'CANCELLED') {
        await this.closeActiveProposalsWithManager(
          queryRunner.manager,
          matchKey,
          actor?.profileKey ?? null,
          'MATCH_CANCELLED',
        );
      }

      const statusRow = await this.stageEngineService.resolveMatchStatus(
        queryRunner.manager,
        dto.status,
      );
      await queryRunner.manager.save(
        RecordStatusMatch,
        queryRunner.manager.create(RecordStatusMatch, {
          dateRecordStatusMatch: new Date(),
          matchStatus_matchStatusKey: statusRow.matchStatusKey,
          match_matchKey: matchKey,
        }),
      );

      if (
        this.playerStatsSyncService &&
        (dto.status === 'PENDING' || dto.status === 'CANCELLED')
      ) {
        const affectedPlayerKeys =
          await this.playerStatsSyncService.extractMatchPlayerKeys(
            queryRunner.manager,
            [matchKey],
          );
        if (affectedPlayerKeys.length > 0) {
          await this.playerStatsSyncService.syncPlayersStatsWithManager(
            queryRunner.manager,
            affectedPlayerKeys,
          );
        }
      }

      await queryRunner.commitTransaction();
      return {
        matchKey: match.matchKey,
        status: dto.status,
        winnerParticipationKey: match.winnerParticipationKey,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al actualizar el estado del partido');
    } finally {
      await queryRunner.release();
    }
  }
}
