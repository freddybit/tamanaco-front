import { DataSource } from 'typeorm';
import { TournamentsSelfService } from './tournaments-self.service';
import { StagesService } from './stages.service';
import { StandingsService } from './standings.service';

describe('TournamentsSelfService (SPEC-021)', () => {
  it('returns empty array when authenticated profile has no linked playerKey', async () => {
    const service = new TournamentsSelfService(
      {} as DataSource,
      {} as StagesService,
      {} as StandingsService,
    );
    const result = await service.getMyTournaments({
      profileKey: 1,
      email: 'admin@tamanaco.com',
      playerKey: null,
      roles: ['ADMIN'],
      permissions: ['tournaments:read_self'],
    } as any);
    expect(result).toEqual([]);
  });

  it('scopes query strictly to authenticated playerKey for both Singles and Doubles', async () => {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        {
          partKey: 5,
          tournament_tourKey: 10,
          tournament: {
            tourKey: 10,
            tourName: 'Copa Tamanaco',
            tourDescription: null,
            status: 'IN_PROGRESS',
            modality: 'DOUBLES',
            startDate: null,
            endDate: null,
            logo: 'tournaments/logos/l1.webp',
            banner: 'tournaments/banners/b1.webp',
            sponsorImage: 'tournaments/sponsors/s1.webp',
            primaryColor: '#1e40af',
            secondaryColor: '#84cc16',
            tertiaryColor: null,
            tennisCategory: { categoryName: '1ra' },
          },
          player: null,
          double: {
            playerDoubles: [
              { player: { firstName: 'Carlos', firstLastname: 'Mendoza' } },
              { player: { firstName: 'Valentina', firstLastname: 'Herrera' } },
            ],
          },
        },
      ]),
    };

    const dataSource = {
      getRepository: jest.fn(() => ({ createQueryBuilder: () => qb })),
    } as unknown as DataSource;
    const stagesService = {
      getTournamentGraph: jest.fn().mockResolvedValue({ stages: [], links: [] }),
    } as unknown as StagesService;
    const standingsService = {
      getStageStandings: jest.fn(),
    } as unknown as StandingsService;

    const storageService = {
      resolvePublicUrl: jest.fn((v: string | null | undefined) =>
        v ? `https://cdn.tamanaco.test/${v}` : null,
      ),
    } as any;

    const service = new TournamentsSelfService(
      dataSource,
      stagesService,
      standingsService,
      storageService,
    );
    const views = await service.getMyTournaments({
      profileKey: 7,
      email: 'player@tamanaco.com',
      playerKey: 42,
      roles: ['PLAYER'],
      permissions: ['tournaments:read_self'],
    } as any);

    expect(qb.where).toHaveBeenCalledWith(
      '(part.player_profileKey = :playerKey OR EXISTS (SELECT 1 FROM playerdouble pd_filter WHERE pd_filter.double_doublekey = part.double_doublekey AND pd_filter.player_profilekey = :playerKey))',
      { playerKey: 42 },
    );
    expect(views).toHaveLength(1);
    expect(views[0].tourKey).toBe(10);
    expect(views[0].myLabel).toBe('Carlos Mendoza / Valentina Herrera');
    expect(views[0].logoUrl).toBe('https://cdn.tamanaco.test/tournaments/logos/l1.webp');
    expect(views[0].bannerUrl).toBe('https://cdn.tamanaco.test/tournaments/banners/b1.webp');
    expect(views[0].sponsorImageUrl).toBe('https://cdn.tamanaco.test/tournaments/sponsors/s1.webp');
    expect(views[0].primaryColor).toBe('#1E40AF');
    expect(views[0].secondaryColor).toBe('#84CC16');
    expect(views[0].tertiaryColor).toBeNull();
  });
});
