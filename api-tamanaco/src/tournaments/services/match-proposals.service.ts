import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { Player } from '../../players/entities/player.entity';
import { PlayerDouble } from '../../players/entities/player-double.entity';
import { Tournament } from '../entities/tournament.entity';
import { Match } from '../entities/match.entity';
import { PlayerMatch } from '../entities/player-match.entity';
import { MatchResultProposal } from '../entities/match-result-proposal.entity';
import { MatchesService } from './matches.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { mapPgError } from '../../payments/utils/pg-error.util';
import {
  extractPlayerKeysFromPlayerMatch,
  formatMatchScoreSummary,
  formatPlayerMatchLabel,
  formatPlayerShortName,
  latestMatchStatusName,
} from '../utils/tournament-helpers.util';
import type {
  CreateMatchProposalDto,
  DisputeMatchProposalDto,
  ResolveDisputeDto,
} from '../dto/match-proposal.dto';
import type { RecordMatchResultDto } from '../dto/match-result.dto';

const ELIGIBLE_MATCH_STATUSES = new Set(['PENDING', 'IN_PROGRESS']);
const ACTIVE_PROPOSAL_STATUSES = ['PENDING_CONFIRMATION', 'DISPUTED'] as const;

export interface MatchProposalActions {
  canPropose: boolean;
  canEdit: boolean;
  canCancel: boolean;
  canConfirm: boolean;
  canDispute: boolean;
}

@Injectable()
export class MatchProposalsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly matchesService: MatchesService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  private assertLinkedPlayerKey(user?: AuthUserDto): number {
    if (!user || user.playerKey == null) {
      throw new ForbiddenException(
        'Tu cuenta no está vinculada a una ficha de jugador.',
      );
    }
    return user.playerKey;
  }

  private resolvePlayerSlot(match: Match, playerKey: number): 1 | 2 | null {
    for (const pm of match.playerMatches ?? []) {
      if (pm.player_profileKey === playerKey) {
        return pm.slotNumber === 1 ? 1 : 2;
      }
      if (
        pm.double?.playerDoubles?.some((pd) => pd.player_profileKey === playerKey)
      ) {
        return pm.slotNumber === 1 ? 1 : 2;
      }
    }
    return null;
  }

  private formatSlotLabel(pm?: PlayerMatch | null): string {
    if (!pm) return 'Por definir';
    if (pm.player) {
      return formatPlayerShortName(pm.player);
    }
    const pds = pm.double?.playerDoubles ?? [];
    if (pds.length > 0) {
      return pds
        .map((pd) => formatPlayerShortName(pd.player))
        .sort()
        .join(' / ');
    }
    if (pm.player_profileKey) return `Jugador #${pm.player_profileKey}`;
    if (pm.double_doubleKey) return `Pareja #${pm.double_doubleKey}`;
    return 'Por definir';
  }

  private formatProfileDisplayName(
    profile?: { player?: Player | null } | null,
  ): string | null {
    if (!profile?.player) return null;
    return formatPlayerShortName(profile.player);
  }

  private mapProposalSummary(p: MatchResultProposal) {
    return {
      proposalKey: p.proposalKey,
      matchKey: p.Match_matchKey,
      proposerSlot: p.proposerSlot,
      proposedByName: this.formatProfileDisplayName(p.proposedByProfile),
      proposedStatus: p.proposedStatus,
      proposedWinnerSlot: p.proposedWinnerSlot,
      proposedSets: p.proposedSets ?? [],
      status: p.status,
      respondedByName: this.formatProfileDisplayName(p.respondedByProfile),
      respondedAt: p.respondedAt ? new Date(p.respondedAt).toISOString() : null,
      disputeReason: p.disputeReason ?? null,
      counterStatus: p.counterStatus ?? null,
      counterWinnerSlot: p.counterWinnerSlot ?? null,
      counterSets: p.counterSets ?? null,
      resolvedByName: this.formatProfileDisplayName(p.resolvedByProfile),
      resolvedAt: p.resolvedAt ? new Date(p.resolvedAt).toISOString() : null,
      resolutionSource: p.resolutionSource ?? null,
      adminNote: p.adminNote ?? null,
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
      updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : null,
    };
  }

  computeActionsForMatch(
    matchStatus: string,
    isBye: boolean,
    hasBothSlots: boolean,
    mySlot: 1 | 2 | null,
    activeProposal: MatchResultProposal | null,
  ): MatchProposalActions {
    if (!mySlot || isBye || !hasBothSlots) {
      return {
        canPropose: false,
        canEdit: false,
        canCancel: false,
        canConfirm: false,
        canDispute: false,
      };
    }

    const isEligible = ELIGIBLE_MATCH_STATUSES.has(matchStatus);
    if (!activeProposal) {
      return {
        canPropose: isEligible,
        canEdit: false,
        canCancel: false,
        canConfirm: false,
        canDispute: false,
      };
    }

    if (activeProposal.status === 'PENDING_CONFIRMATION') {
      const isProposerSide = mySlot === activeProposal.proposerSlot;
      return {
        canPropose: false,
        canEdit: isProposerSide,
        canCancel: isProposerSide,
        canConfirm: !isProposerSide,
        canDispute: !isProposerSide,
      };
    }

    return {
      canPropose: false,
      canEdit: false,
      canCancel: false,
      canConfirm: false,
      canDispute: false,
    };
  }

  private async lockAndLoadMatch(
    manager: EntityManager,
    tourKey: number,
    matchKey: number,
  ): Promise<Match> {
    const locked = await manager.findOne(Match, {
      where: { matchKey },
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) {
      throw new NotFoundException(
        `Partido #${matchKey} no encontrado en el torneo #${tourKey}`,
      );
    }

    const match = await manager.findOne(Match, {
      where: { matchKey },
      relations: {
        tournamentStage: { parentStage: true, Tournament: true },
        playerMatches: {
          player: true,
          double: { playerDoubles: { player: true } },
        },
        recordStatusMatches: { matchStatus: true },
      },
    });
    if (!match || match.tournamentStage?.tournament_tourKey !== tourKey) {
      throw new NotFoundException(
        `Partido #${matchKey} no encontrado en el torneo #${tourKey}`,
      );
    }
    return match;
  }

  private assertEligibleMatch(match: Match): void {
    const status = latestMatchStatusName(match.recordStatusMatches);
    if (match.isBye || status === 'BYE') {
      throw new BadRequestException(
        'No se pueden reportar resultados en un partido BYE.',
      );
    }
    if (!ELIGIBLE_MATCH_STATUSES.has(status)) {
      throw new ConflictException(
        `El partido no admite propuestas porque su estado actual es ${status}.`,
      );
    }
    const pm1 = (match.playerMatches ?? []).find((pm) => pm.slotNumber === 1);
    const pm2 = (match.playerMatches ?? []).find((pm) => pm.slotNumber === 2);
    if (!pm1 || !pm2) {
      throw new BadRequestException(
        'El partido debe tener ambos participantes asignados para reportar resultado.',
      );
    }
  }

  private async findActiveProposalWithManager(
    manager: EntityManager,
    matchKey: number,
  ): Promise<MatchResultProposal | null> {
    return manager.findOne(MatchResultProposal, {
      where: {
        Match_matchKey: matchKey,
        status: In([...ACTIVE_PROPOSAL_STATUSES]),
      },
      relations: {
        proposedByProfile: { player: true },
        respondedByProfile: { player: true },
        resolvedByProfile: { player: true },
      },
    });
  }

  async propose(
    user: AuthUserDto,
    tourKey: number,
    matchKey: number,
    dto: CreateMatchProposalDto,
  ) {
    const playerKey = this.assertLinkedPlayerKey(user);
    const validated = this.matchesService.validateResultPayload(dto);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const match = await this.lockAndLoadMatch(
        queryRunner.manager,
        tourKey,
        matchKey,
      );
      const mySlot = this.resolvePlayerSlot(match, playerKey);
      if (!mySlot) {
        throw new ForbiddenException(
          'Solo puedes reportar resultados de tus propios partidos.',
        );
      }
      this.assertEligibleMatch(match);

      const existing = await this.findActiveProposalWithManager(
        queryRunner.manager,
        matchKey,
      );
      if (existing) {
        throw new ConflictException(
          'Este partido ya tiene una propuesta pendiente o en disputa.',
        );
      }

      const now = new Date();
      const entity = queryRunner.manager.create(MatchResultProposal, {
        Match_matchKey: matchKey,
        proposedByProfileKey: user.profileKey,
        proposerSlot: mySlot,
        proposedStatus: dto.status,
        proposedWinnerSlot: validated.winnerSlot,
        proposedSets: validated.sets,
        status: 'PENDING_CONFIRMATION',
        createdAt: now,
        updatedAt: now,
      });

      const saved = await queryRunner.manager.save(MatchResultProposal, entity);
      await queryRunner.commitTransaction();

      if (this.notificationsService) {
        const rivalSlot = mySlot === 1 ? 2 : 1;
        const rivalPm = (match.playerMatches ?? []).find(
          (pm) => pm.slotNumber === rivalSlot,
        );
        const myPm = (match.playerMatches ?? []).find(
          (pm) => pm.slotNumber === mySlot,
        );
        const rivalPlayerKeys = extractPlayerKeysFromPlayerMatch(rivalPm);
        const tourName =
          match.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`;
        const proposerLabel =
          (user.player ? formatPlayerShortName(user.player as Player) : null) ??
          formatPlayerMatchLabel(myPm);

        void this.notificationsService
          .notifyMatchProposalCreated({
            recipientPlayerKeys: rivalPlayerKeys,
            tourKey,
            tourName,
            matchKey,
            proposerLabel,
            scoreSummary: formatMatchScoreSummary(dto.status, validated.sets),
          })
          .catch(() => undefined);
      }

      return this.mapProposalSummary({
        ...saved,
        proposedByProfile: { player: user.player as Player | null },
      } as MatchResultProposal);
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al crear la propuesta de resultado');
    } finally {
      await queryRunner.release();
    }
  }

  async updatePending(
    user: AuthUserDto,
    tourKey: number,
    matchKey: number,
    dto: CreateMatchProposalDto,
  ) {
    const playerKey = this.assertLinkedPlayerKey(user);
    const validated = this.matchesService.validateResultPayload(dto);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const match = await this.lockAndLoadMatch(
        queryRunner.manager,
        tourKey,
        matchKey,
      );
      const mySlot = this.resolvePlayerSlot(match, playerKey);
      if (!mySlot) {
        throw new ForbiddenException(
          'Solo puedes editar propuestas de tus propios partidos.',
        );
      }
      this.assertEligibleMatch(match);

      const active = await this.findActiveProposalWithManager(
        queryRunner.manager,
        matchKey,
      );
      if (!active) {
        throw new NotFoundException(
          'No existe una propuesta activa para este partido.',
        );
      }
      if (active.status !== 'PENDING_CONFIRMATION') {
        throw new ConflictException(
          'Solo se pueden editar propuestas que estén pendientes de confirmación.',
        );
      }
      if (active.proposerSlot !== mySlot) {
        throw new ForbiddenException(
          'Solo el lado que propuso el resultado puede editarlo.',
        );
      }

      const now = new Date();
      await queryRunner.manager.update(
        MatchResultProposal,
        { proposalKey: active.proposalKey },
        {
          proposedStatus: dto.status,
          proposedWinnerSlot: validated.winnerSlot,
          proposedSets: validated.sets,
          proposedByProfileKey: user.profileKey,
          updatedAt: now,
        },
      );

      await queryRunner.commitTransaction();

      if (this.notificationsService) {
        const rivalSlot = mySlot === 1 ? 2 : 1;
        const rivalPm = (match.playerMatches ?? []).find(
          (pm) => pm.slotNumber === rivalSlot,
        );
        const myPm = (match.playerMatches ?? []).find(
          (pm) => pm.slotNumber === mySlot,
        );
        const rivalPlayerKeys = extractPlayerKeysFromPlayerMatch(rivalPm);
        const tourName =
          match.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`;
        const proposerLabel =
          (user.player ? formatPlayerShortName(user.player as Player) : null) ??
          formatPlayerMatchLabel(myPm);

        void this.notificationsService
          .notifyMatchProposalCreated({
            recipientPlayerKeys: rivalPlayerKeys,
            tourKey,
            tourName,
            matchKey,
            proposerLabel,
            scoreSummary: formatMatchScoreSummary(dto.status, validated.sets),
          })
          .catch(() => undefined);
      }

      return this.mapProposalSummary({
        ...active,
        proposedStatus: dto.status,
        proposedWinnerSlot: validated.winnerSlot,
        proposedSets: validated.sets,
        proposedByProfileKey: user.profileKey,
        updatedAt: now,
      });
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al actualizar la propuesta de resultado');
    } finally {
      await queryRunner.release();
    }
  }

  async cancelPending(user: AuthUserDto, tourKey: number, matchKey: number) {
    const playerKey = this.assertLinkedPlayerKey(user);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const match = await this.lockAndLoadMatch(
        queryRunner.manager,
        tourKey,
        matchKey,
      );
      const mySlot = this.resolvePlayerSlot(match, playerKey);
      if (!mySlot) {
        throw new ForbiddenException(
          'Solo puedes cancelar propuestas de tus propios partidos.',
        );
      }

      const active = await this.findActiveProposalWithManager(
        queryRunner.manager,
        matchKey,
      );
      if (!active) {
        throw new NotFoundException(
          'No existe una propuesta activa para este partido.',
        );
      }
      if (active.status !== 'PENDING_CONFIRMATION') {
        throw new ConflictException(
          'Solo se pueden cancelar propuestas pendientes de confirmación.',
        );
      }
      if (active.proposerSlot !== mySlot) {
        throw new ForbiddenException(
          'Solo el lado que propuso el resultado puede cancelarlo.',
        );
      }

      await queryRunner.manager.update(
        MatchResultProposal,
        { proposalKey: active.proposalKey },
        {
          status: 'CANCELLED',
          updatedAt: new Date(),
        },
      );

      await queryRunner.commitTransaction();
      return { cancelled: true, proposalKey: active.proposalKey };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al cancelar la propuesta de resultado');
    } finally {
      await queryRunner.release();
    }
  }

  async confirmProposal(user: AuthUserDto, tourKey: number, matchKey: number) {
    const playerKey = this.assertLinkedPlayerKey(user);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const match = await this.lockAndLoadMatch(
        queryRunner.manager,
        tourKey,
        matchKey,
      );
      const mySlot = this.resolvePlayerSlot(match, playerKey);
      if (!mySlot) {
        throw new ForbiddenException(
          'Solo puedes confirmar resultados de tus propios partidos.',
        );
      }
      this.assertEligibleMatch(match);

      const active = await this.findActiveProposalWithManager(
        queryRunner.manager,
        matchKey,
      );
      if (!active) {
        throw new NotFoundException(
          'No existe una propuesta pendiente para este partido.',
        );
      }
      if (active.status !== 'PENDING_CONFIRMATION') {
        throw new ConflictException(
          'La propuesta no se encuentra pendiente de confirmación.',
        );
      }
      if (active.proposerSlot === mySlot) {
        throw new ForbiddenException(
          'No puedes auto-confirmar una propuesta enviada por tu lado.',
        );
      }

      const officialDto: RecordMatchResultDto = {
        status: active.proposedStatus,
        winnerSlot:
          active.proposedStatus === 'COMPLETED'
            ? undefined
            : (active.proposedWinnerSlot ?? undefined),
        sets: active.proposedSets ?? [],
      };

      const officialResult = await this.matchesService.recordResultWithManager(
        queryRunner.manager,
        tourKey,
        matchKey,
        officialDto,
      );

      const now = new Date();
      await queryRunner.manager.update(
        MatchResultProposal,
        { proposalKey: active.proposalKey },
        {
          status: 'CONFIRMED',
          respondedByProfileKey: user.profileKey,
          respondedAt: now,
          updatedAt: now,
        },
      );

      await queryRunner.commitTransaction();

      if (this.notificationsService) {
        const pms = match.playerMatches ?? [];
        const pm1 = pms.find((pm) => pm.slotNumber === 1);
        const pm2 = pms.find((pm) => pm.slotNumber === 2);
        const allPlayerKeys = [
          ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
        ];
        const tourName =
          match.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`;

        void this.notificationsService
          .notifyMatchResultOfficial({
            recipientPlayerKeys: allPlayerKeys,
            tourKey,
            tourName,
            matchKey,
            slot1Label: formatPlayerMatchLabel(pm1),
            slot2Label: formatPlayerMatchLabel(pm2),
            scoreSummary: formatMatchScoreSummary(
              officialDto.status,
              officialDto.sets,
            ),
          })
          .catch(() => undefined);

        if ((officialResult.affectedMatches ?? []).length > 0) {
          void this.notifyPropagatedMatches(
            tourKey,
            officialResult.affectedMatches ?? [],
          ).catch(() => undefined);
        }
      }

      return {
        proposal: this.mapProposalSummary({
          ...active,
          status: 'CONFIRMED',
          respondedByProfileKey: user.profileKey,
          respondedAt: now,
          updatedAt: now,
        }),
        officialResult,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al confirmar la propuesta de resultado');
    } finally {
      await queryRunner.release();
    }
  }

  async disputeProposal(
    user: AuthUserDto,
    tourKey: number,
    matchKey: number,
    dto: DisputeMatchProposalDto,
  ) {
    const playerKey = this.assertLinkedPlayerKey(user);

    let counterPatch: {
      counterStatus: 'COMPLETED' | 'WALKOVER' | 'RETIRED' | null;
      counterWinnerSlot: 1 | 2 | null;
      counterSets: NonNullable<RecordMatchResultDto['sets']> | null;
    } = {
      counterStatus: null,
      counterWinnerSlot: null,
      counterSets: null,
    };

    if (dto.counterResult) {
      const validatedCounter = this.matchesService.validateResultPayload(
        dto.counterResult,
      );
      counterPatch = {
        counterStatus: dto.counterResult.status,
        counterWinnerSlot: validatedCounter.winnerSlot,
        counterSets: validatedCounter.sets,
      };
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const match = await this.lockAndLoadMatch(
        queryRunner.manager,
        tourKey,
        matchKey,
      );
      const mySlot = this.resolvePlayerSlot(match, playerKey);
      if (!mySlot) {
        throw new ForbiddenException(
          'Solo puedes disputar resultados de tus propios partidos.',
        );
      }

      const active = await this.findActiveProposalWithManager(
        queryRunner.manager,
        matchKey,
      );
      if (!active) {
        throw new NotFoundException(
          'No existe una propuesta pendiente para este partido.',
        );
      }
      if (active.status !== 'PENDING_CONFIRMATION') {
        throw new ConflictException(
          'La propuesta ya no se encuentra pendiente de respuesta.',
        );
      }
      if (active.proposerSlot === mySlot) {
        throw new ForbiddenException(
          'No puedes rechazar una propuesta enviada por tu lado.',
        );
      }

      const now = new Date();
      const reason = dto.disputeReason.trim();
      await queryRunner.manager.update(
        MatchResultProposal,
        { proposalKey: active.proposalKey },
        {
          status: 'DISPUTED',
          disputeReason: reason,
          counterStatus: counterPatch.counterStatus,
          counterWinnerSlot: counterPatch.counterWinnerSlot,
          counterSets: counterPatch.counterSets,
          respondedByProfileKey: user.profileKey,
          respondedAt: now,
          updatedAt: now,
        },
      );

      await queryRunner.commitTransaction();

      if (this.notificationsService) {
        const proposerPm = (match.playerMatches ?? []).find(
          (pm) => pm.slotNumber === active.proposerSlot,
        );
        const myPm = (match.playerMatches ?? []).find(
          (pm) => pm.slotNumber === mySlot,
        );
        const tourName =
          match.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`;
        const disputerLabel =
          (user.player ? formatPlayerShortName(user.player as Player) : null) ??
          formatPlayerMatchLabel(myPm);

        void this.notificationsService
          .notifyMatchProposalDisputed({
            recipientProfileKeys: [active.proposedByProfileKey],
            recipientPlayerKeys: extractPlayerKeysFromPlayerMatch(proposerPm),
            excludeProfileKey: user.profileKey,
            tourKey,
            tourName,
            matchKey,
            disputerLabel,
          })
          .catch(() => undefined);
      }

      return this.mapProposalSummary({
        ...active,
        status: 'DISPUTED',
        disputeReason: reason,
        ...counterPatch,
        respondedByProfileKey: user.profileKey,
        respondedAt: now,
        updatedAt: now,
      });
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al registrar la disputa del partido');
    } finally {
      await queryRunner.release();
    }
  }

  async getActiveProposalsByMatchKeys(
    matchKeys: number[],
  ): Promise<Map<number, MatchResultProposal>> {
    const map = new Map<number, MatchResultProposal>();
    if (matchKeys.length === 0) return map;

    const rows = await this.dataSource.getRepository(MatchResultProposal).find({
      where: {
        Match_matchKey: In(matchKeys),
        status: In([...ACTIVE_PROPOSAL_STATUSES]),
      },
      relations: {
        proposedByProfile: { player: true },
        respondedByProfile: { player: true },
        resolvedByProfile: { player: true },
      },
    });
    for (const r of rows) {
      map.set(r.Match_matchKey, r);
    }
    return map;
  }

  async getPendingResultsForPlayer(user: AuthUserDto) {
    const playerKey = this.assertLinkedPlayerKey(user);

    const playerDoubles = await this.dataSource
      .getRepository(PlayerDouble)
      .find({
        where: { player_profileKey: playerKey },
        select: { double_doubleKey: true },
      });
    const doubleKeys = Array.from(
      new Set(
        playerDoubles
          .map((pd) => pd.double_doubleKey)
          .filter((k): k is number => typeof k === 'number'),
      ),
    );

    const pmQb = this.dataSource
      .getRepository(PlayerMatch)
      .createQueryBuilder('pm')
      .select('DISTINCT pm.match_matchKey', 'matchKey')
      .where('pm.player_profileKey = :playerKey', { playerKey });

    if (doubleKeys.length > 0) {
      pmQb.orWhere('pm.double_doubleKey IN (:...doubleKeys)', { doubleKeys });
    }

    const rawRows = await pmQb.getRawMany<{ matchKey: number }>();
    const matchKeys = Array.from(
      new Set(rawRows.map((r) => Number(r.matchKey)).filter((k) => k > 0)),
    );

    if (matchKeys.length === 0) {
      return {
        awaitingMyConfirmation: [],
        submittedByMe: [],
        disputed: [],
        totalActionable: 0,
      };
    }

    const proposals = await this.dataSource
      .getRepository(MatchResultProposal)
      .find({
        where: {
          Match_matchKey: In(matchKeys),
          status: In([...ACTIVE_PROPOSAL_STATUSES]),
        },
        relations: {
          match: {
            tournamentStage: { parentStage: true, Tournament: true },
            playerMatches: {
              player: true,
              double: { playerDoubles: { player: true } },
            },
            recordStatusMatches: { matchStatus: true },
          },
          proposedByProfile: { player: true },
          respondedByProfile: { player: true },
          resolvedByProfile: { player: true },
        },
        order: { updatedAt: 'DESC' },
      });

    const awaitingMyConfirmation: Array<Record<string, any>> = [];
    const submittedByMe: Array<Record<string, any>> = [];
    const disputed: Array<Record<string, any>> = [];

    for (const p of proposals) {
      const m = p.match;
      if (!m) continue;
      const mySlot = this.resolvePlayerSlot(m, playerKey);
      if (!mySlot) continue;

      const pm1 = (m.playerMatches ?? []).find((pm) => pm.slotNumber === 1);
      const pm2 = (m.playerMatches ?? []).find((pm) => pm.slotNumber === 2);
      const stage = m.tournamentStage;
      const stageName = stage?.parentStage
        ? `${stage.parentStage.stageName} · ${stage.stageName}`
        : stage?.stageName ?? 'Fase';
      const tour = stage?.Tournament;

      const item = {
        tourKey: tour?.tourKey ?? stage?.tournament_tourKey ?? 0,
        tourName: tour?.tourName ?? 'Torneo',
        modality: tour?.modality ?? 'SINGLES',
        stageName,
        roundNumber: m.roundNumber,
        matchKey: m.matchKey,
        matchStatus: latestMatchStatusName(m.recordStatusMatches),
        mySlot,
        slot1Label: this.formatSlotLabel(pm1),
        slot2Label: this.formatSlotLabel(pm2),
        proposal: this.mapProposalSummary(p),
      };

      if (p.status === 'DISPUTED') {
        disputed.push(item);
      } else if (mySlot !== p.proposerSlot) {
        awaitingMyConfirmation.push(item);
      } else {
        submittedByMe.push(item);
      }
    }

    return {
      awaitingMyConfirmation,
      submittedByMe,
      disputed,
      totalActionable: awaitingMyConfirmation.length,
    };
  }

  async countOpenDisputesByTourKeys(
    tourKeys: number[],
  ): Promise<Map<number, number>> {
    const map = new Map<number, number>();
    if (tourKeys.length === 0) return map;

    const rows = await this.dataSource
      .getRepository(MatchResultProposal)
      .createQueryBuilder('p')
      .innerJoin('p.match', 'm')
      .innerJoin('m.tournamentStage', 'st')
      .select('st.tournament_tourKey', 'tourKey')
      .addSelect('COUNT(p.proposalKey)', 'cnt')
      .where('p.status = :status', { status: 'DISPUTED' })
      .andWhere('st.tournament_tourKey IN (:...tourKeys)', { tourKeys })
      .groupBy('st.tournament_tourKey')
      .getRawMany<{ tourKey: string | number; cnt: string | number }>();

    for (const r of rows) {
      map.set(Number(r.tourKey), Number(r.cnt));
    }
    return map;
  }

  async listTournamentDisputes(tourKey: number, includeResolved = false) {
    const exists = await this.dataSource
      .getRepository(Tournament)
      .existsBy({ tourKey });
    if (!exists) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const statuses = includeResolved
      ? ['DISPUTED', 'RESOLVED_BY_ADMIN']
      : ['DISPUTED'];

    const rows = await this.dataSource
      .getRepository(MatchResultProposal)
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.match', 'm')
      .innerJoinAndSelect('m.tournamentStage', 'st')
      .leftJoinAndSelect('st.parentStage', 'parentStage')
      .leftJoinAndSelect('m.playerMatches', 'pm')
      .leftJoinAndSelect('pm.player', 'pmPlayer')
      .leftJoinAndSelect('pm.double', 'pmDouble')
      .leftJoinAndSelect('pmDouble.playerDoubles', 'pd')
      .leftJoinAndSelect('pd.player', 'pdPlayer')
      .leftJoinAndSelect('p.proposedByProfile', 'propBy')
      .leftJoinAndSelect('propBy.player', 'propByPlayer')
      .leftJoinAndSelect('p.respondedByProfile', 'respBy')
      .leftJoinAndSelect('respBy.player', 'respByPlayer')
      .leftJoinAndSelect('p.resolvedByProfile', 'resBy')
      .leftJoinAndSelect('resBy.player', 'resByPlayer')
      .where('st.tournament_tourKey = :tourKey', { tourKey })
      .andWhere('p.status IN (:...statuses)', { statuses })
      .orderBy('p.updatedAt', 'DESC')
      .getMany();

    return rows.map((p) => {
      const m = p.match;
      const pm1 = (m.playerMatches ?? []).find((pm) => pm.slotNumber === 1);
      const pm2 = (m.playerMatches ?? []).find((pm) => pm.slotNumber === 2);
      const stageName = m.tournamentStage?.parentStage
        ? `${m.tournamentStage.parentStage.stageName} · ${m.tournamentStage.stageName}`
        : m.tournamentStage?.stageName ?? 'Fase';

      return {
        ...this.mapProposalSummary(p),
        stageKey: m.tournamentStage_tournamentStageKey,
        stageName,
        roundNumber: m.roundNumber,
        slot1Label: this.formatSlotLabel(pm1),
        slot2Label: this.formatSlotLabel(pm2),
        hasCounterResult: p.counterStatus != null,
      };
    });
  }

  async resolveDispute(
    user: AuthUserDto,
    tourKey: number,
    proposalKey: number,
    dto: ResolveDisputeDto,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const existing = await queryRunner.manager.findOne(MatchResultProposal, {
        where: { proposalKey },
        relations: {
          match: { tournamentStage: true },
          proposedByProfile: { player: true },
          respondedByProfile: { player: true },
        },
      });
      if (
        !existing ||
        existing.match?.tournamentStage?.tournament_tourKey !== tourKey
      ) {
        throw new NotFoundException(
          `Disputa #${proposalKey} no encontrada en el torneo #${tourKey}`,
        );
      }

      await queryRunner.manager.findOne(Match, {
        where: { matchKey: existing.Match_matchKey },
        lock: { mode: 'pessimistic_write' },
      });

      if (existing.status !== 'DISPUTED') {
        throw new ConflictException(
          'Esta propuesta ya no está en disputa abierta.',
        );
      }

      let resultDto: RecordMatchResultDto;
      if (dto.mode === 'ACCEPT_PROPOSER') {
        resultDto = {
          status: existing.proposedStatus,
          winnerSlot:
            existing.proposedStatus === 'COMPLETED'
              ? undefined
              : (existing.proposedWinnerSlot ?? undefined),
          sets: existing.proposedSets ?? [],
        };
      } else if (dto.mode === 'ACCEPT_COUNTER') {
        if (!existing.counterStatus) {
          throw new BadRequestException(
            'El rival no envió un contramarcador para aceptar.',
          );
        }
        resultDto = {
          status: existing.counterStatus,
          winnerSlot:
            existing.counterStatus === 'COMPLETED'
              ? undefined
              : (existing.counterWinnerSlot ?? undefined),
          sets: existing.counterSets ?? [],
        };
      } else {
        if (!dto.customResult) {
          throw new BadRequestException(
            'Debes enviar customResult cuando mode es CUSTOM.',
          );
        }
        resultDto = dto.customResult;
      }

      const officialResult = await this.matchesService.recordResultWithManager(
        queryRunner.manager,
        tourKey,
        existing.Match_matchKey,
        resultDto,
      );

      const now = new Date();
      const note = dto.adminNote?.trim() || null;
      await queryRunner.manager.update(
        MatchResultProposal,
        { proposalKey: existing.proposalKey },
        {
          status: 'RESOLVED_BY_ADMIN',
          resolutionSource: dto.mode,
          resolvedByProfileKey: user.profileKey,
          resolvedAt: now,
          adminNote: note,
          updatedAt: now,
        },
      );

      await queryRunner.commitTransaction();

      if (this.notificationsService) {
        void this.notifyResolvedMatch(
          tourKey,
          existing.Match_matchKey,
          resultDto,
          officialResult.affectedMatches ?? [],
        ).catch(() => undefined);
      }

      return {
        proposal: this.mapProposalSummary({
          ...existing,
          status: 'RESOLVED_BY_ADMIN',
          resolutionSource: dto.mode,
          resolvedByProfileKey: user.profileKey,
          resolvedAt: now,
          adminNote: note,
          updatedAt: now,
        }),
        officialResult,
      };
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }
      mapPgError(error, 'Error al resolver la disputa del partido');
    } finally {
      await queryRunner.release();
    }
  }

  private async notifyResolvedMatch(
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
        const allPlayerKeys = [
          ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
        ];
        if (allPlayerKeys.length > 0) {
          await this.notificationsService.notifyMatchResultOfficial({
            recipientPlayerKeys: allPlayerKeys,
            tourKey,
            tourName:
              loaded.tournamentStage?.Tournament?.tourName ?? `Torneo #${tourKey}`,
            matchKey,
            slot1Label: formatPlayerMatchLabel(pm1),
            slot2Label: formatPlayerMatchLabel(pm2),
            scoreSummary: formatMatchScoreSummary(dto.status, dto.sets),
          });
        }
      }

      if (affectedMatchKeys.length > 0) {
        await this.notifyPropagatedMatches(tourKey, affectedMatchKeys);
      }
    } catch {
      // Fire-and-forget: never disrupt committed dispute resolution
    }
  }

  private async notifyPropagatedMatches(
    tourKey: number,
    affectedMatchKeys: number[],
  ): Promise<void> {
    if (!this.notificationsService) return;
    try {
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
        const playerKeys = [
          ...new Set(pms.flatMap((pm) => extractPlayerKeysFromPlayerMatch(pm))),
        ];
        if (playerKeys.length === 0) continue;
        const pm1 = pms.find((pm) => pm.slotNumber === 1);
        const pm2 = pms.find((pm) => pm.slotNumber === 2);
        await this.notificationsService.notifyMatchAssignedOrUpdated({
          recipientPlayerKeys: playerKeys,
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
      // Fire-and-forget: never disrupt committed match confirmation
    }
  }
}
