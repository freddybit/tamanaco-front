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
});
