import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { formatPitchLabel, formatPitchVenueLabel, VenueService } from './venue.service';

describe('VenueService (TAM-19)', () => {
  let service: VenueService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [VenueService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(VenueService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('requests GET /headquarters', () => {
    const mock = [{ headquartersKey: 1, name: 'Sede Principal', address: 'Av. Principal', place_placeKey: 10 }];
    let result: unknown;
    service.getHeadquarters().subscribe((res) => (result = res));

    const req = httpMock.expectOne(`${environment.apiUrl}/headquarters`);
    expect(req.request.method).toBe('GET');
    req.flush(mock);
    expect(result).toEqual(mock);
  });

  it('requests GET /pitches with optional headquartersKey / clubKey query params', () => {
    service.getPitches({ headquartersKey: 2 }).subscribe();
    const req1 = httpMock.expectOne(
      (r) => r.url === `${environment.apiUrl}/pitches` && r.params.get('headquartersKey') === '2',
    );
    expect(req1.request.method).toBe('GET');
    req1.flush([]);

    service.getPitches({ clubKey: 5 }).subscribe();
    const req2 = httpMock.expectOne(
      (r) => r.url === `${environment.apiUrl}/pitches` && r.params.get('clubKey') === '5',
    );
    expect(req2.request.method).toBe('GET');
    req2.flush([]);

    service.getPitches().subscribe();
    const req3 = httpMock.expectOne(`${environment.apiUrl}/pitches`);
    expect(req3.request.params.keys()).toHaveLength(0);
    req3.flush([]);
  });

  it('formats pitch and venue labels safely', () => {
    expect(formatPitchLabel({ pitchNumber: 3, description: 'Cancha Central' })).toBe('Cancha Central');
    expect(formatPitchLabel({ pitchNumber: 4, description: '   ' })).toBe('Cancha 4');
    expect(
      formatPitchVenueLabel({
        pitchKey: 1,
        pitchNumber: 1,
        description: null,
        place_placeKey: 1,
        club_clubKey: null,
        headquarters_headquartersKey: 2,
        headquarters: { headquartersKey: 2, name: 'Sede Norte' },
      }),
    ).toBe('Sede Norte');
    expect(
      formatPitchVenueLabel({
        pitchKey: 2,
        pitchNumber: 2,
        description: null,
        place_placeKey: 1,
        club_clubKey: 3,
        headquarters_headquartersKey: null,
        club: { clubKey: 3, clubName: 'Club Tamanaco' },
      }),
    ).toBe('Club Tamanaco');
    expect(formatPitchVenueLabel(null)).toBeNull();
  });
});
