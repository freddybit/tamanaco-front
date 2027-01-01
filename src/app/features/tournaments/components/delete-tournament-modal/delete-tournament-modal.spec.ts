import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DeleteTournamentModal } from './delete-tournament-modal';
import { TournamentsService } from '../../services/tournaments.service';

describe('DeleteTournamentModal (SPEC-037 Esc. 1)', () => {
  let fixture: ComponentFixture<DeleteTournamentModal>;
  let component: DeleteTournamentModal;
  let svc: {
    getDeleteImpact: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    svc = {
      getDeleteImpact: vi.fn(),
      remove: vi.fn().mockReturnValue(
        of({
          message: 'Torneo #7 eliminado exitosamente',
          deletedTourKey: 7,
          paymentHandling: 'KEEP_CREDIT',
          recalculatedAccountsCount: 2,
          deletedPaymentsCount: 0,
          adjustedPaymentsCount: 0,
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [DeleteTournamentModal],
      providers: [{ provide: TournamentsService, useValue: svc }],
    }).compileComponents();

    fixture = TestBed.createComponent(DeleteTournamentModal);
    component = fixture.componentInstance;
  });

  it('shows payment handling choice when appliedPaymentsCount > 0 and sends admin selection', () => {
    svc.getDeleteImpact.mockReturnValue(
      of({
        tourKey: 7,
        tourName: 'Copa Tamanaco',
        status: 'IN_PROGRESS',
        stagesCount: 2,
        matchesCount: 6,
        playedMatchesCount: 3,
        participationsCount: 8,
        chargesCount: 8,
        appliedPaymentsCount: 2,
        appliedPaymentsTotalUsd: 100,
        exclusivePaymentsCount: 1,
        sharedPaymentsCount: 1,
      }),
    );

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('tourName', 'Copa Tamanaco');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Acción irreversible');
    expect(text).toContain('Conservar pagos como saldo a favor');
    expect(text).toContain('Eliminar / descontar pagos aplicados');
    expect(component.paymentHandling()).toBe('KEEP_CREDIT');

    const deletedSpy = vi.fn();
    component.deleted.subscribe(deletedSpy);

    component.paymentHandling.set('REVERSE_APPLIED_PAYMENTS');
    component.confirmDelete();

    expect(svc.remove).toHaveBeenCalledWith(7, 'REVERSE_APPLIED_PAYMENTS');
    expect(deletedSpy).toHaveBeenCalled();
  });

  it('hides payment choice fieldset when appliedPaymentsCount === 0', () => {
    svc.getDeleteImpact.mockReturnValue(
      of({
        tourKey: 8,
        tourName: 'Borrador Open',
        status: 'DRAFT',
        stagesCount: 0,
        matchesCount: 0,
        playedMatchesCount: 0,
        participationsCount: 0,
        chargesCount: 0,
        appliedPaymentsCount: 0,
        appliedPaymentsTotalUsd: 0,
        exclusivePaymentsCount: 0,
        sharedPaymentsCount: 0,
      }),
    );

    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 8);
    fixture.componentRef.setInput('tourName', 'Borrador Open');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.pay-choice')).toBeNull();
    component.confirmDelete();
    expect(svc.remove).toHaveBeenCalledWith(8, 'KEEP_CREDIT');
  });
});
