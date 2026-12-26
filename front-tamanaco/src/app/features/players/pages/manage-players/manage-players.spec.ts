import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { PlayersService } from '../../services/players.service';
import { ManagePlayers } from './manage-players';

describe('ManagePlayers (SPEC-031)', () => {
  let fixture: ComponentFixture<ManagePlayers>;

  beforeEach(async () => {
    const playersMock = {
      findAllWithRelations: vi.fn().mockReturnValue(
        of([
          { profileKey: 1, firstName: 'Carlos', firstLastname: 'Mendoza', sex: 'M', playerClubs: [], playerTennisCategories: [] },
          { profileKey: 2, firstName: 'Ana', firstLastname: 'Pérez', sex: 'F', playerClubs: [], playerTennisCategories: [] },
          { profileKey: 3, firstName: 'Luis', firstLastname: 'Gómez', sex: 'masculino', playerClubs: [], playerTennisCategories: [] },
        ]),
      ),
      delete: vi.fn().mockReturnValue(of({ deleted: true, profileKey: 1 })),
    };

    await TestBed.configureTestingModule({
      imports: [ManagePlayers],
      providers: [
        provideRouter([]),
        { provide: PlayersService, useValue: playersMock },
        { provide: AuthService, useValue: { hasPermission: () => true } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManagePlayers);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('displays Total, Hombres, and Mujeres KPIs and removes Clubes afiliados activos', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Total de jugadores registrados');
    expect(text).toContain('Hombres (Masculino)');
    expect(text).toContain('Mujeres (Femenino)');
    expect(text).not.toContain('Clubes afiliados activos');
    const values = Array.from(fixture.nativeElement.querySelectorAll('.ui-kpi-value')).map(
      (el) => (el as HTMLElement).textContent?.trim(),
    );
    expect(values).toEqual(['3', '2', '1']);
  });
});
