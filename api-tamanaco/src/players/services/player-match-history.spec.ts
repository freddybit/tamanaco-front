import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PlayersService } from './players.service';
import { PlayerRepository } from '../repositories/player.repository';
import { Player } from '../entities/player.entity';
import { PlayerDouble } from '../entities/player-double.entity';
import { PlayerMatch } from '../../tournaments/entities/player-match.entity';
import { Match } from '../../tournaments/entities/match.entity';

function buildPlayer(overrides: Partial<Player> & { profileKey: number; firstName: string; firstLastname: string }): Player {
  return {
    secondName: null,
    secondLastname: null,
    isActive: true,
    emails: [{ address: 'secret@example.com' }] as any,
    phones: [{ areaCode: '+58', operatorCode: '412', phoneNumber: '1234567' }] as any,
    identityDocument: { type: 'V', docNumber: '99999999' } as any,
    account: { balance: -150 } as any,
    ...overrides,
  } as Player;
}

describe('PlayersService.getPlayerMatchHistory', () => {
  const createHarness = (opts: {
    activePlayerFound?: boolean;
    playerExists?: boolean;
    doubleKeys?: number[];
    matchKeys?: number[];
    matches?: Partial<Match>[];
  }) => {
    const playerRepoMock = {
      findDirectoryPlayerById: jest
        .fn()
        .mockResolvedValue(opts.activePlayerFound === false ? null : { profileKey: 10, isActive: true }),
    } as unknown as PlayerRepository;

    const existsBy = jest.fn().mockResolvedValue(opts.playerExists !== false);
    const findDoubles = jest
      .fn()
      .mockResolvedValue((opts.doubleKeys ?? []).map((k) => ({ double_doubleKey: k })));
    const qb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn()
        .mockResolvedValue((opts.matchKeys ?? []).map((k) => ({ matchKey: k }))),
    };
    const findMatches = jest.fn().mockResolvedValue(opts.matches ?? []);

    const dataSourceMock = {
      getRepository: jest.fn((entity: unknown) => {
        if (entity === Player) return { existsBy };
        if (entity === PlayerDouble) return { find: findDoubles };
        if (entity === PlayerMatch) return { createQueryBuilder: () => qb };
        if (entity === Match) return { find: findMatches };
        throw new Error(`Unexpected repository requested: ${String(entity)}`);
      }),
    } as unknown as DataSource;

    const service = new PlayersService(
      playerRepoMock,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      dataSourceMock,
    );

    return { service, qb, findMatches, playerRepoMock };
  };

  it('throws 404 when requireActive is true and player is inactive/missing', async () => {
    const { service } = createHarness({ activePlayerFound: false });
    await expect(service.getPlayerMatchHistory(999, { requireActive: true })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns empty summary when player has no matches without calling Match.find', async () => {
    const { service, findMatches, qb } = createHarness({ doubleKeys: [], matchKeys: [] });
    const res = await service.getPlayerMatchHistory(10, { requireActive: true });

    expect(res).toEqual({
      profileKey: 10,
      summary: { total: 0, played: 0, won: 0, lost: 0, pending: 0, byes: 0 },
      matches: [],
    });
    expect(qb.orWhere).not.toHaveBeenCalled();
    expect(findMatches).not.toHaveBeenCalled();
  });

  it('orients Singles slot 1 win, slot 2 loss (with TB & super-TB), Doubles, WO, Retired, BYE, and PENDING', async () => {
    const me = buildPlayer({ profileKey: 10, firstName: 'Carlos', firstLastname: 'Mendoza' });
    const partner = buildPlayer({ profileKey: 20, firstName: 'Luis', firstLastname: 'Díaz' });
    const oppInactive = buildPlayer({
      profileKey: 30,
      firstName: 'Ana',
      firstLastname: 'Pérez',
      isActive: false,
    });
    const opp2 = buildPlayer({ profileKey: 40, firstName: 'Elena', firstLastname: 'Gómez' });

    const matches: Partial<Match>[] = [
      // 1) Singles slot 1 WIN with tiebreak and super tiebreak
      {
        matchKey: 1,
        roundNumber: 1,
        matchOrder: 1,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        tournamentStage_tournamentStageKey: 5,
        tournamentStage: {
          tournamentStageKey: 5,
          stageName: 'Grupo A',
          format: 'GROUPS',
          tournament_tourKey: 100,
          parentStage: { stageName: 'Fase de Grupos' } as any,
          Tournament: { tourKey: 100, tourName: 'Copa Tamanaco', modality: 'SINGLES' } as any,
        } as any,
        playerMatches: [
          { slotNumber: 1, matchDate: new Date('2026-05-02T14:00:00Z'), player_profileKey: 10, double_doubleKey: null, player: me } as any,
          { slotNumber: 2, matchDate: new Date('2026-05-02T14:00:00Z'), player_profileKey: 30, double_doubleKey: null, player: oppInactive } as any,
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 7, gamesPlayerTwo: 6, tieBreak: true, superTieBreak: false, tiePlayerOne: 7, tiePlayerTwo: 4 } as any,
          { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false, tiePlayerOne: null, tiePlayerTwo: null } as any,
          { setNumber: 3, gamesPlayerOne: 10, gamesPlayerTwo: 7, tieBreak: false, superTieBreak: true, tiePlayerOne: null, tiePlayerTwo: null } as any,
        ],
        recordStatusMatches: [
          { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date('2026-05-02T16:00:00Z'), matchStatus: { statusName: 'COMPLETED' } } as any,
        ],
        winnerParticipation: { player_profileKey: 10, double_doubleKey: null } as any,
      },
      // 2) Singles slot 2 LOSS (score oriented for player 10!)
      {
        matchKey: 2,
        roundNumber: 2,
        matchOrder: 1,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        tournamentStage_tournamentStageKey: 6,
        tournamentStage: {
          tournamentStageKey: 6,
          stageName: 'Semifinal',
          format: 'KNOCKOUT',
          tournament_tourKey: 100,
          parentStage: null,
          Tournament: { tourKey: 100, tourName: 'Copa Tamanaco', modality: 'SINGLES' } as any,
        } as any,
        playerMatches: [
          { slotNumber: 1, matchDate: new Date('2026-05-05T14:00:00Z'), player_profileKey: 40, double_doubleKey: null, player: opp2 } as any,
          { slotNumber: 2, matchDate: new Date('2026-05-05T14:00:00Z'), player_profileKey: 10, double_doubleKey: null, player: me } as any,
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3, tieBreak: false, superTieBreak: false, tiePlayerOne: null, tiePlayerTwo: null } as any,
          { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 2, tieBreak: false, superTieBreak: false, tiePlayerOne: null, tiePlayerTwo: null } as any,
        ],
        recordStatusMatches: [
          { recordStatusMatchKey: 2, dateRecordStatusMatch: new Date('2026-05-05T16:00:00Z'), matchStatus: { statusName: 'COMPLETED' } } as any,
        ],
        winnerParticipation: { player_profileKey: 40, double_doubleKey: null } as any,
      },
      // 3) Doubles WIN via winnerParticipation.double_doubleKey
      {
        matchKey: 3,
        roundNumber: 1,
        matchOrder: 2,
        isBye: false,
        isWalkover: true,
        isRetired: false,
        tournamentStage_tournamentStageKey: 7,
        tournamentStage: {
          tournamentStageKey: 7,
          stageName: 'Final',
          format: 'KNOCKOUT',
          tournament_tourKey: 200,
          parentStage: null,
          Tournament: { tourKey: 200, tourName: 'Dobles Verano', modality: 'DOUBLES' } as any,
        } as any,
        playerMatches: [
          {
            slotNumber: 1,
            matchDate: new Date('2026-06-01T14:00:00Z'),
            player_profileKey: null,
            double_doubleKey: 77,
            double: { playerDoubles: [{ player: me }, { player: partner }] },
          } as any,
          {
            slotNumber: 2,
            matchDate: new Date('2026-06-01T14:00:00Z'),
            player_profileKey: null,
            double_doubleKey: 88,
            double: { playerDoubles: [{ player: oppInactive }, { player: opp2 }] },
          } as any,
        ],
        sets: [],
        recordStatusMatches: [
          { recordStatusMatchKey: 3, dateRecordStatusMatch: new Date('2026-06-01T15:00:00Z'), matchStatus: { statusName: 'WALKOVER' } } as any,
        ],
        winnerParticipation: { player_profileKey: null, double_doubleKey: 77 } as any,
      },
      // 4) Retired LOSS with partial set
      {
        matchKey: 4,
        roundNumber: 1,
        matchOrder: 3,
        isBye: false,
        isWalkover: false,
        isRetired: true,
        tournamentStage_tournamentStageKey: 8,
        tournamentStage: {
          tournamentStageKey: 8,
          stageName: 'Ronda 1',
          format: 'KNOCKOUT',
          tournament_tourKey: 201,
          parentStage: null,
          Tournament: { tourKey: 201, tourName: 'Abierto Julio', modality: 'SINGLES' } as any,
        } as any,
        playerMatches: [
          { slotNumber: 1, matchDate: new Date('2026-04-01T12:00:00Z'), player_profileKey: 10, double_doubleKey: null, player: me } as any,
          { slotNumber: 2, matchDate: new Date('2026-04-01T12:00:00Z'), player_profileKey: 40, double_doubleKey: null, player: opp2 } as any,
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 2, gamesPlayerTwo: 5, tieBreak: false, superTieBreak: false, tiePlayerOne: null, tiePlayerTwo: null } as any,
        ],
        recordStatusMatches: [
          { recordStatusMatchKey: 4, dateRecordStatusMatch: new Date('2026-04-01T13:00:00Z'), matchStatus: { statusName: 'RETIRED' } } as any,
        ],
        winnerParticipation: { player_profileKey: 40, double_doubleKey: null } as any,
      },
      // 5) BYE & 6) PENDING without matchDate
      {
        matchKey: 5,
        roundNumber: 1,
        matchOrder: 4,
        isBye: true,
        isWalkover: false,
        isRetired: false,
        tournamentStage_tournamentStageKey: 8,
        tournamentStage: {
          tournamentStageKey: 8,
          stageName: 'Ronda 1',
          format: 'KNOCKOUT',
          tournament_tourKey: 201,
          parentStage: null,
          Tournament: { tourKey: 201, tourName: 'Abierto Julio', modality: 'SINGLES' } as any,
        } as any,
        playerMatches: [
          { slotNumber: 1, matchDate: new Date('2026-03-01T10:00:00Z'), player_profileKey: 10, double_doubleKey: null, player: me } as any,
        ],
        sets: [],
        recordStatusMatches: [
          { recordStatusMatchKey: 5, dateRecordStatusMatch: new Date('2026-03-01T10:00:00Z'), matchStatus: { statusName: 'BYE' } } as any,
        ],
        winnerParticipation: { player_profileKey: 10, double_doubleKey: null } as any,
      },
      {
        matchKey: 6,
        roundNumber: 2,
        matchOrder: 1,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        tournamentStage_tournamentStageKey: 9,
        tournamentStage: {
          tournamentStageKey: 9,
          stageName: 'Cuartos',
          format: 'KNOCKOUT',
          tournament_tourKey: 300,
          parentStage: null,
          Tournament: { tourKey: 300, tourName: 'Próximo Torneo', modality: 'SINGLES' } as any,
        } as any,
        playerMatches: [
          { slotNumber: 1, matchDate: null as any, player_profileKey: 10, double_doubleKey: null, player: me } as any,
          { slotNumber: 2, matchDate: null as any, player_profileKey: 40, double_doubleKey: null, player: opp2 } as any,
        ],
        sets: [],
        recordStatusMatches: [],
        winnerParticipation: null,
      },
    ];

    const { service, qb } = createHarness({
      doubleKeys: [77],
      matchKeys: [1, 2, 3, 4, 5, 6],
      matches,
    });

    const res = await service.getPlayerMatchHistory(10, { requireActive: true });

    expect(qb.orWhere).toHaveBeenCalledWith('pm.double_doubleKey IN (:...doubleKeys)', {
      doubleKeys: [77],
    });
    expect(res.summary).toEqual({
      total: 6,
      played: 4,
      won: 2,
      lost: 2,
      pending: 1,
      byes: 1,
    });

    // Reverse-chronological ordering with nulls last
    expect(res.matches.map((m) => m.matchKey)).toEqual([3, 2, 1, 4, 5, 6]);

    const doublesWin = res.matches[0];
    expect(doublesWin.outcome).toBe('WIN');
    expect(doublesWin.scoreFormatted).toBe('W.O.');
    expect(doublesWin.partner).toEqual({ profileKey: 20, fullName: 'Luis Díaz', isActive: true });
    expect(doublesWin.opponents).toEqual([
      { profileKey: 30, fullName: 'Ana Pérez', isActive: false },
      { profileKey: 40, fullName: 'Elena Gómez', isActive: true },
    ]);

    const slot2Loss = res.matches[1];
    expect(slot2Loss.outcome).toBe('LOSS');
    expect(slot2Loss.scoreFormatted).toBe('3-6, 2-6');
    expect(slot2Loss.setsFor).toBe(0);
    expect(slot2Loss.setsAgainst).toBe(2);
    expect(slot2Loss.gamesFor).toBe(5);
    expect(slot2Loss.gamesAgainst).toBe(12);

    const slot1Win = res.matches[2];
    expect(slot1Win.outcome).toBe('WIN');
    expect(slot1Win.stageName).toBe('Fase de Grupos · Grupo A');
    expect(slot1Win.scoreFormatted).toBe('7-6(4), 4-6, [10-7]');
    expect(slot1Win.setsFor).toBe(2);
    expect(slot1Win.setsAgainst).toBe(1);
    expect(slot1Win.opponents[0].isActive).toBe(false);

    const retLoss = res.matches[3];
    expect(retLoss.outcome).toBe('LOSS');
    expect(retLoss.scoreFormatted).toBe('2-5 (Ret.)');

    const byeMatch = res.matches[4];
    expect(byeMatch.outcome).toBe('BYE');
    expect(byeMatch.scoreFormatted).toBe('BYE');
    expect(byeMatch.opponentLabel).toBe('BYE');

    const pendingMatch = res.matches[5];
    expect(pendingMatch.outcome).toBe('PENDING');
    expect(pendingMatch.scoreFormatted).toBe('—');
    expect(pendingMatch.matchDate).toBeNull();

    // Strict privacy check: zero private/financial fields anywhere
    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain('secret@example.com');
    expect(serialized).not.toContain('1234567');
    expect(serialized).not.toContain('99999999');
    expect(serialized).not.toContain('balance');
    expect(serialized).not.toContain('identityDocument');
  });
});
