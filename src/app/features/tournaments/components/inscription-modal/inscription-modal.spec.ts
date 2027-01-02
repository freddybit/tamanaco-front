import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InscriptionModal } from './inscription-modal';
import { TournamentsService } from '../../services/tournaments.service';
import { splitDoublesPreview } from '../../utils/tournament-labels.util';

describe('InscriptionModal (SPEC-022)', () => {
  let fixture: ComponentFixture<InscriptionModal>;
  let component: InscriptionModal;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InscriptionModal],
      providers: [
        {
          provide: TournamentsService,
          useValue: { registerParticipation: vi.fn().mockReturnValue(of({ warnings: [] })) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InscriptionModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tournament', {
      tourKey: 1,
      tourName: 'Copa Dobles',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'DOUBLES',
      defaultFee: 50.01,
      participations: [],
    });
    fixture.componentRef.setInput('players', [
      { profileKey: 1, firstName: 'Ana', firstLastname: 'Gil', statusName: 'Moroso' },
      { profileKey: 2, firstName: 'Luis', firstLastname: 'Paz', statusName: 'Al día' },
    ]);
    fixture.detectChanges();
  });

  it('computes exact 50/50 split preview for odd amounts and shows non-blocking Moroso alert', () => {
    expect(splitDoublesPreview(50.01)).toEqual([25.01, 25]);
    component.playerOneKey.set(1);
    component.playerTwoKey.set(2);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('25.01');
    expect(text).toContain('25.00');
    expect(text).toContain('Moroso');
    expect(component.canSubmit()).toBe(true);
  });

  it('excludes players already enrolled solo or in a doubles pair', () => {
    fixture.componentRef.setInput('players', [
      { profileKey: 1, firstName: 'Ana', firstLastname: 'Gil', statusName: 'Al día' },
      { profileKey: 2, firstName: 'Luis', firstLastname: 'Paz', statusName: 'Al día' },
      { profileKey: 3, firstName: 'Eva', firstLastname: 'Luz', statusName: 'Al día' },
      { profileKey: 4, firstName: 'Max', firstLastname: 'Roa', statusName: 'Al día' },
    ]);
    fixture.componentRef.setInput('tournament', {
      tourKey: 1,
      tourName: 'Copa Dobles',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'DOUBLES',
      defaultFee: 50,
      participations: [
        {
          partKey: 10,
          player_profileKey: 1,
          double_doubleKey: null,
          players: [],
        },
        {
          partKey: 11,
          player_profileKey: null,
          double_doubleKey: 20,
          players: [
            { profileKey: 2, fullName: 'Luis Paz' },
            { profileKey: 3, fullName: 'Eva Luz' },
          ],
        },
      ],
    });
    fixture.detectChanges();

    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([4]);
    const optionsText = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('select option'),
    )
      .map((o) => o.textContent ?? '')
      .join(' ');
    expect(optionsText).toContain('Max Roa');
    expect(optionsText).not.toContain('Ana Gil');
    expect(optionsText).not.toContain('Luis Paz');
    expect(optionsText).not.toContain('Eva Luz');
  });

  it('filters candidates by tournament branch (MALE, FEMALE, MIXED) normalizing sex values', () => {
    fixture.componentRef.setInput('players', [
      { profileKey: 1, firstName: 'Carlos', firstLastname: 'Sosa', sex: 'M', statusName: 'Al día' },
      { profileKey: 2, firstName: 'Diego', firstLastname: 'Rivas', sex: 'Masculino', statusName: 'Al día' },
      { profileKey: 3, firstName: 'Sofia', firstLastname: 'Mora', sex: 'F', statusName: 'Al día' },
      { profileKey: 4, firstName: 'Elena', firstLastname: 'Vera', sex: 'Femenino', statusName: 'Al día' },
      { profileKey: 5, firstName: 'Alex', firstLastname: 'Nulo', sex: null, statusName: 'Al día' },
    ]);

    fixture.componentRef.setInput('tournament', {
      tourKey: 2,
      tourName: 'Open Masculino',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'SINGLES',
      branch: 'MALE',
      defaultFee: 40,
      participations: [],
    });
    fixture.detectChanges();
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([1, 2]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Masculino');

    fixture.componentRef.setInput('tournament', {
      tourKey: 3,
      tourName: 'Open Femenino',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'SINGLES',
      branch: 'FEMALE',
      defaultFee: 40,
      participations: [],
    });
    fixture.detectChanges();
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([3, 4]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Femenino');

    fixture.componentRef.setInput('tournament', {
      tourKey: 4,
      tourName: 'Open Mixto',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'SINGLES',
      branch: 'MIXED',
      defaultFee: 40,
      participations: [],
    });
    fixture.detectChanges();
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([1, 2, 3, 4, 5]);
  });

  it('filters candidates by optional inclusive [min, max] age range, validates bounds, and excludes missing birthday', () => {
    const today = new Date();
    const birthdayForAge = (years: number): string => {
      const y = today.getUTCFullYear() - years;
      const m = String(today.getUTCMonth() + 1).padStart(2, '0');
      const d = String(today.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    fixture.componentRef.setInput('tournament', {
      tourKey: 10,
      tourName: 'Open Masculino Senior',
      tourDescription: null,
      startDate: null,
      endDate: null,
      status: 'OPEN',
      modality: 'SINGLES',
      branch: 'MALE',
      defaultFee: 40,
      participations: [],
    });
    fixture.componentRef.setInput('players', [
      { profileKey: 1, firstName: 'Leo', firstLastname: 'Joven', sex: 'M', birthday: birthdayForAge(18), statusName: 'Al día' },
      { profileKey: 2, firstName: 'Max', firstLastname: 'Medio', sex: 'M', birthday: birthdayForAge(30), statusName: 'Al día' },
      { profileKey: 3, firstName: 'Raul', firstLastname: 'Senior', sex: 'M', birthday: birthdayForAge(45), statusName: 'Al día' },
      { profileKey: 4, firstName: 'Sin', firstLastname: 'Fecha', sex: 'M', birthday: null, statusName: 'Al día' },
      { profileKey: 5, firstName: 'Ana', firstLastname: 'Dama', sex: 'F', birthday: birthdayForAge(30), statusName: 'Al día' },
    ]);
    fixture.detectChanges();

    // Without age filter: all MALE players including missing birthday appear
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([1, 2, 3, 4]);
    expect(component.missingBirthdayExcludedCount()).toBe(0);

    // minAge only
    component.form.controls.minAge.setValue('30');
    fixture.detectChanges();
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([2, 3]);
    expect(component.missingBirthdayExcludedCount()).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('sin fecha de nacimiento');

    // maxAge only
    component.form.controls.minAge.setValue('');
    component.form.controls.maxAge.setValue('30');
    fixture.detectChanges();
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([1, 2]);
    expect(component.missingBirthdayExcludedCount()).toBe(1);

    // Inclusive [min, max]
    component.form.controls.minAge.setValue('18');
    component.form.controls.maxAge.setValue('45');
    fixture.detectChanges();
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([1, 2, 3]);
    expect(component.missingBirthdayExcludedCount()).toBe(1);

    // min > max validation
    component.form.controls.minAge.setValue('40');
    component.form.controls.maxAge.setValue('20');
    fixture.detectChanges();
    expect(component.ageFilterError()).toContain('mínima');
    expect(component.hasActiveAgeFilter()).toBe(false);
    expect(component.filteredPlayers().map((p) => p.profileKey)).toEqual([1, 2, 3, 4]);

    // negative age validation
    component.form.controls.minAge.setValue('-5');
    component.form.controls.maxAge.setValue('');
    fixture.detectChanges();
    expect(component.ageFilterError()).toContain('negativas');
    expect(component.hasActiveAgeFilter()).toBe(false);
  });
});
