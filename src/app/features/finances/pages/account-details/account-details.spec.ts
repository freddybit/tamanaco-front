import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { AccountDetails } from './account-details';

describe('AccountDetails (SPEC-026)', () => {
  let component: AccountDetails;
  let fixture: ComponentFixture<AccountDetails>;
  let financesServiceMock: {
    getAccountById: ReturnType<typeof vi.fn>;
    getAccountStatement: ReturnType<typeof vi.fn>;
    getProducts: ReturnType<typeof vi.fn>;
    getPaymentMethods: ReturnType<typeof vi.fn>;
    getAvailableParticipations: ReturnType<typeof vi.fn>;
    createPayment: ReturnType<typeof vi.fn>;
    updatePayment: ReturnType<typeof vi.fn>;
    exportAccountStatement: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    financesServiceMock = {
      getAccountById: vi.fn().mockReturnValue(
        of({
          accountKey: 1,
          accountNumber: 100010,
          statusAccount: 'ACTIVE',
          balance: -100,
          creditLimit: 0,
          availableCredit: 0,
          currency: 'USD',
          lastPaymentDate: '2026-12-05T12:00:00Z',
          lastChargeDate: '2026-12-01T12:00:00Z',
          createdAt: '2026-11-01T12:00:00Z',
          updatedAt: '2026-12-05T12:00:00Z',
          player: {
            profileKey: 10,
            fullName: 'Carlos Mendoza',
            docNumber: '28100201',
            docType: 'V',
            clubs: [],
          },
          delinquencyStatus: 'Moroso',
          openChargesCount: 1,
          totalCharged: 100,
          totalPaid: 0,
          charges: [
            {
              chargeKey: 1,
              chargeAmount: 100,
              chargeDate: '2026-12-01T12:00:00Z',
              chargeStatus: 'PENDING',
              paidAmount: 0,
              balanceRemaining: 100,
              currency: 'USD',
              product_productKey: 1,
              participation_parKey: null,
              account_accountKey: 1,
              origin: 'product',
              originLabel: 'Producto',
              description: 'Mensualidad',
              allocations: [],
            },
          ],
          payments: [
            {
              paymentKey: 5,
              paymentAmount: 54.27,
              originalAmount: 50,
              paymentDate: '2026-12-05T12:00:00Z',
              bolivarExchange: 1.0854,
              vesEquivalent: null,
              transmitter: 'Carlos Mendoza',
              receptor: 'Club Tamanaco',
              badge: 'EUR',
              paymentMethod_payMetKey: 2,
              paymentMethodName: 'Efectivo',
              account_accountKey: 1,
              allocatedAmount: 54.27,
              unallocatedAmount: 0,
              allocations: [],
            },
          ],
        }),
      ),
      getAccountStatement: vi.fn().mockReturnValue(
        of({
          generatedAt: '2026-12-10T12:00:00Z',
          account: {
            accountKey: 1,
            accountNumber: 100010,
            statusAccount: 'ACTIVE',
            balance: -45.73,
            creditLimit: 0,
            availableCredit: 0,
            currency: 'USD',
            lastPaymentDate: '2026-12-05T12:00:00Z',
            lastChargeDate: '2026-12-01T12:00:00Z',
            createdAt: '2026-11-01T12:00:00Z',
            updatedAt: '2026-12-05T12:00:00Z',
            player_profileKey: 10,
          },
          player: {
            profileKey: 10,
            fullName: 'Carlos Mendoza',
            docNumber: '28100201',
            docType: 'V',
            clubs: [],
          },
          delinquencyStatus: 'Moroso',
          totalPending: 45.73,
          period: {
            fromDate: null,
            toDate: null,
            openingBalance: 0,
            closingBalance: -45.73,
            totalChargesInPeriod: 100,
            totalPaymentsInPeriod: 54.27,
            cancelledChargesCount: 0,
          },
          charges: [],
          payments: [],
          movements: [
            {
              date: '2026-12-01T12:00:00Z',
              type: 'CHARGE',
              reference: 'Cargo #1',
              description: 'Mensualidad diciembre',
              originLabel: 'Producto',
              debitUsd: 100,
              creditUsd: 0,
              runningBalance: -100,
              status: 'Pendiente',
            },
            {
              date: '2026-12-05T12:00:00Z',
              type: 'PAYMENT',
              reference: 'Pago #5',
              description: 'Pago recibido: €50.00 (EUR · tasa 1.0854)',
              originLabel: 'Efectivo',
              debitUsd: 0,
              creditUsd: 54.27,
              runningBalance: -45.73,
              status: 'Aplicado',
            },
          ],
        }),
      ),
      getProducts: vi.fn().mockReturnValue(of([])),
      getPaymentMethods: vi.fn().mockReturnValue(
        of([{ payMetKey: 2, typeMethod: 'Pago Móvil' }]),
      ),
      getAvailableParticipations: vi.fn().mockReturnValue(of([])),
      createPayment: vi.fn().mockReturnValue(of({})),
      updatePayment: vi.fn().mockReturnValue(of({})),
      exportAccountStatement: vi.fn().mockReturnValue(
        of(
          new HttpResponse({
            body: new Blob(['%PDF-'], { type: 'application/pdf' }),
            headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="estado.pdf"' }),
          }),
        ),
      ),
    };

    const authMock = {
      hasPermission: (slug: string) =>
        ['payments:read', 'payments:create', 'payments:update', 'payments:delete'].includes(slug),
    };

    await TestBed.configureTestingModule({
      imports: [AccountDetails],
      providers: [
        provideRouter([]),
        { provide: FinancesService, useValue: financesServiceMock },
        { provide: AuthService, useValue: authMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountDetails);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('accountKey', '1');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('locks rate at 1 in USD, unlocks for VES/EUR, and previews converted USD amount', () => {
    component.openPanel('payment');
    expect(component.paymentForm.controls.badge.value).toBe('USD');
    expect(component.paymentForm.controls.bolivarExchange.disabled).toBe(true);
    expect(component.paymentForm.controls.bolivarExchange.value).toBe(1);

    component.paymentForm.controls.badge.setValue('VES');
    component.onBadgeChange();
    expect(component.paymentForm.controls.bolivarExchange.enabled).toBe(true);
    expect(component.paymentForm.controls.bolivarExchange.value).toBe(0);

    component.paymentForm.patchValue({ originalAmount: 2625, bolivarExchange: 52.5 });
    expect(component.convertedUsdPreview).toBe(50);
    expect(component.isConvertedAmountTooLow).toBe(false);
  });

  it('validates manual allocations against converted USD amount, not originalAmount', () => {
    component.openPanel('payment');
    component.paymentForm.patchValue({
      badge: 'VES',
      originalAmount: 2625,
      paymentDate: '2026-12-10',
    });
    component.onBadgeChange();
    component.paymentForm.controls.bolivarExchange.setValue(52.5);

    component.allocationMode.set('MANUAL');
    component.setManualAllocation(1, '60');
    expect(component.manualCreditSurplus).toBe(0);

    component.submitPayment();
    expect(component.modalError()).toContain('$50.00 USD');
    expect(financesServiceMock.createPayment).not.toHaveBeenCalled();

    component.setManualAllocation(1, '40');
    expect(component.manualCreditSurplus).toBe(10);
    component.submitPayment();
    expect(financesServiceMock.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        originalAmount: 2625,
        badge: 'VES',
        bolivarExchange: 52.5,
        allocations: [{ chargeKey: 1, amountApplied: 40 }],
      }),
    );
  });

  it('preloads originalAmount and 4-decimal rate when editing an existing EUR payment', () => {
    const eurPayment = component.account()!.payments[0];
    component.startEditPayment(eurPayment);

    expect(component.paymentForm.controls.badge.value).toBe('EUR');
    expect(component.paymentForm.controls.originalAmount.value).toBe(50);
    expect(component.paymentForm.controls.bolivarExchange.value).toBe(1.0854);
    expect(component.paymentForm.controls.bolivarExchange.enabled).toBe(true);
    expect(component.convertedUsdPreview).toBe(54.27);
  });

  it('renders received amount, 4-dec rate, and accounting USD amount in payments tab', () => {
    component.activeTab.set('payments');
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('€50.00');
    expect(text).toContain('1.0854');
    expect(text).toContain('$54.27');
  });

  it('SPEC-027/030: selects period preset, exports PDF with dates, omits CSV/Excel buttons, and uses Tamanaco Asociación Deportiva', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('Estado CSV');
    expect(text).not.toContain('.xlsx');
    expect(text).toContain('Descargar Estado PDF');
    expect(component.paymentForm.controls.receptor.value).toBe('Tamanaco Asociación Deportiva');

    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    component.applyPeriodPreset('this_month');
    const raw = component.statementPeriodForm.getRawValue();
    expect(raw.fromDate).toMatch(/^\d{4}-\d{2}-01$/);
    expect(raw.toDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    component.exportStatement();
    expect(financesServiceMock.exportAccountStatement).toHaveBeenCalledWith(1, {
      fromDate: raw.fromDate,
      toDate: raw.toDate,
    });
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('SPEC-030: falls back to relacion-cuenta-<num>.pdf when Content-Disposition is missing', () => {
    financesServiceMock.exportAccountStatement.mockReturnValueOnce(
      of(new HttpResponse({ body: new Blob(['%PDF-'], { type: 'application/pdf' }) })),
    );
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let downloadedName = '';
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedName = this.download;
      });

    component.exportStatement();
    expect(downloadedName).toBe('relacion-cuenta-100010.pdf');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('TAM-15: renders chronological Libro Diario tab with movements and empty state', () => {
    expect(financesServiceMock.getAccountStatement).toHaveBeenCalledWith(1, {
      fromDate: undefined,
      toDate: undefined,
    });

    component.activeTab.set('ledger');
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Libro Diario (2)');
    expect(text).toContain('Mensualidad diciembre');
    expect(text).toContain('-$100.00');
    expect(text).toContain('+$54.27');
    expect(text).toContain('-$45.73');
    expect(text).toContain('Cargo');
    expect(text).toContain('Pago');

    financesServiceMock.getAccountStatement.mockReturnValueOnce(
      of({
        ...component.statement()!,
        movements: [],
      }),
    );
    component.applyPeriodPreset('this_month');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sin movimientos registrados');
  });
});
