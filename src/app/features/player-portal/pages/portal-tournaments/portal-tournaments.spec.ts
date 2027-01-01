import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PortalTournaments } from './portal-tournaments';

describe('PortalTournaments (SPEC-039)', () => {
  const createFixture = async (mode: 'my' | 'explore') => {
    const portalService = {
      getMyTournaments: vi.fn().mockReturnValue(
        of([
          {
            tourKey: 1,
            tourName: 'Copa Tamanaco',
            tourDescription: 'Abierto',
            status: 'IN_PROGRESS',
            modality: 'SINGLES',
            startDate: null,
            endDate: null,
            logo: '/images/logos/tamanaco-logo.png',
            banner: null,
            sponsorImage: null,
            logoUrl: null,
            bannerUrl: null,
            sponsorImageUrl: null,
            primaryColor: '#041162',
            secondaryColor: null,
            tertiaryColor: null,
            categoryName: 'Primera',
            participantsCount: 8,
            isEnrolled: true,
            myParticipationKey: 11,
            myLabel: 'Carlos Mendoza',
          },
        ]),
      ),
      getExploreTournaments: vi.fn().mockReturnValue(
        of([
          {
            tourKey: 2,
            tourName: 'Copa Primavera',
            tourDescription: 'Dobles',
            status: 'OPEN',
            modality: 'DOUBLES',
            startDate: null,
            endDate: null,
            logo: '/images/logos/tamanaco-logo.png',
            banner: null,
            sponsorImage: null,
            logoUrl: null,
            bannerUrl: null,
            sponsorImageUrl: null,
            primaryColor: '#15803d',
            secondaryColor: null,
            tertiaryColor: null,
            categoryName: 'Segunda',
            participantsCount: 6,
            isEnrolled: false,
            myParticipationKey: null,
            myLabel: null,
          },
        ]),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [PortalTournaments],
      providers: [
        provideRouter([]),
        { provide: PlayerPortalService, useValue: portalService },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { mode } } },
        },
      ],
    }).compileComponents();

    const fixture: ComponentFixture<PortalTournaments> = TestBed.createComponent(PortalTournaments);
    fixture.detectChanges();
    return { fixture, portalService };
  };

  it('loads Mis Torneos in mode=my without PDF buttons', async () => {
    const { fixture, portalService } = await createFixture('my');
    expect(portalService.getMyTournaments).toHaveBeenCalledTimes(1);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Mis Torneos');
    expect(text).toContain('Copa Tamanaco');
    expect(text).not.toContain('PDF');
  });

  it('loads Explorar Torneos in mode=explore without PDF buttons', async () => {
    TestBed.resetTestingModule();
    const { fixture, portalService } = await createFixture('explore');
    expect(portalService.getExploreTournaments).toHaveBeenCalledTimes(1);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Explorar Torneos');
    expect(text).toContain('Copa Primavera');
    expect(text).not.toContain('PDF');
  });
});
