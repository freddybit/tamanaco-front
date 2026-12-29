import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { TournamentsService } from '../../../tournaments/services/tournaments.service';
import { PlayerSelfProfile } from './player-self-profile';

describe('PlayerSelfProfile (SPEC-018 & SPEC-025)', () => {
  let component: PlayerSelfProfile;
  let fixture: ComponentFixture<PlayerSelfProfile>;
  let logoutSpy: ReturnType<typeof vi.fn>;
  let mockFinancesService: {
    getMyStatement: ReturnType<typeof vi.fn>;
    exportMyStatement: ReturnType<typeof vi.fn>;
  };
  let mockTournamentsService: {
    getMyTournaments: ReturnType<typeof vi.fn>;
    getMyTournamentStats: ReturnType<typeof vi.fn>;
    exportMyStageStandingsPdf: ReturnType<typeof vi.fn>;
    exportMyBracketPdf: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    logoutSpy = vi.fn();
    mockFinancesService = {
      getMyStatement: vi.fn().mockReturnValue(
        of({
          generatedAt: '2026-12-26T12:00:00Z',
          account: {
            accountKey: 1,
            accountNumber: 100010,
            statusAccount: 'ACTIVE',
            balance: -15,
            creditLimit: 50,
            availableCredit: 35,
            currency: 'USD',
            lastPaymentDate: '2026-12-01T00:00:00Z',
            lastChargeDate: '2026-12-05T00:00:00Z',
            createdAt: '2026-11-01T00:00:00Z',
            updatedAt: '2026-12-05T00:00:00Z',
            player_profileKey: 10,
          },
          player: {
            profileKey: 10,
            fullName: 'Carlos Mendoza',
            docNumber: '28100201',
            docType: 'V',
            clubs: ['Club Tamanaco'],
          },
          delinquencyStatus: 'Al día',
          totalPending: 15,
          period: {
            fromDate: null,
            toDate: null,
            openingBalance: 0,
            closingBalance: -15,
            totalChargesInPeriod: 45,
            totalPaymentsInPeriod: 30,
            cancelledChargesCount: 1,
          },
          charges: [
            {
              chargeKey: 2,
              chargeAmount: 15,
              chargeDate: '2026-12-05T00:00:00Z',
              chargeStatus: 'PENDING',
              paidAmount: 0,
              balanceRemaining: 15,
              currency: 'USD',
              product_productKey: 1,
              participation_parKey: null,
              account_accountKey: 1,
              origin: 'product',
              originLabel: 'Producto',
              description: 'Pelotas Babolat',
              allocations: [],
            },
            {
              chargeKey: 3,
              chargeAmount: 40,
              chargeDate: '2026-12-06T00:00:00Z',
              chargeStatus: 'CANCELLED',
              paidAmount: 0,
              balanceRemaining: 0,
              currency: 'USD',
              product_productKey: 3,
              participation_parKey: null,
              account_accountKey: 1,
              origin: 'product',
              originLabel: 'Producto',
              description: 'Cargo anulado demo',
              allocations: [],
            },
          ],
          payments: [
            {
              paymentKey: 1,
              paymentAmount: 30,
              originalAmount: 1575,
              paymentDate: '2026-12-01T00:00:00Z',
              bolivarExchange: 52.5,
              vesEquivalent: 1575,
              transmitter: 'Carlos',
              receptor: 'Club',
              badge: 'VES',
              paymentMethod_payMetKey: 2,
              paymentMethodName: 'Pago Móvil',
              account_accountKey: 1,
              allocatedAmount: 30,
              unallocatedAmount: 0,
              allocations: [],
            },
          ],
          movements: [
            {
              date: '2026-12-01T00:00:00Z',
              type: 'PAYMENT',
              reference: 'Pago #1',
              description: 'Pago recibido (VES · tasa 52.50)',
              originLabel: 'Pago Móvil',
              debitUsd: 0,
              creditUsd: 30,
              runningBalance: 30,
              status: 'Aplicado',
            },
            {
              date: '2026-12-06T00:00:00Z',
              type: 'CHARGE_CANCELLED',
              reference: 'Cargo #3',
              description: 'Cargo anulado demo',
              originLabel: 'Producto',
              debitUsd: 0,
              creditUsd: 0,
              originalChargeAmount: 40,
              runningBalance: 30,
              status: 'Anulado',
            },
          ],
        }),
      ),
      exportMyStatement: vi.fn().mockReturnValue(
        of(
          new HttpResponse({
            body: new Blob(['%PDF-'], { type: 'application/pdf' }),
            headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="estado.pdf"' }),
          }),
        ),
      ),
    };

    const mockAuthService = {
      displayName: signal('Carlos Mendoza'),
      logout: logoutSpy,
    };

    mockTournamentsService = {
      getMyTournaments: vi.fn().mockReturnValue(
        of([
          {
            tourKey: 10,
            tourName: 'Copa Tamanaco',
            tourDescription: null,
            status: 'IN_PROGRESS',
            modality: 'SINGLES',
            startDate: null,
            endDate: null,
            categoryName: '1ra',
            myParticipationKey: 5,
            myLabel: 'Carlos Mendoza',
            stages: [],
            links: [],
            standings: [
              {
                stageKey: 30,
                stageName: 'Fase de Grupos',
                appliedTiebreakers: ['POINTS'],
                advanceCount: 1,
                bestRunnersUpCount: 0,
                bestRunnersUp: [],
                groups: [
                  {
                    groupStageKey: 31,
                    groupName: 'Grupo A',
                    rows: [
                      {
                        participationKey: 5,
                        label: 'Carlos Mendoza',
                        seedNumber: 1,
                        position: 1,
                        played: 2,
                        won: 2,
                        lost: 0,
                        winPct: 100,
                        walkoverWins: 0,
                        walkoverLosses: 0,
                        setsPlayed: 4,
                        setsWon: 4,
                        setsLost: 0,
                        setsDiff: 4,
                        setsWinPct: 100,
                        gamesPlayed: 30,
                        gamesWon: 24,
                        gamesLost: 6,
                        gamesDiff: 18,
                        gamesWinPct: 80,
                        points: 6,
                        rankingPosition: 1,
                        manualTiebreakRank: null,
                        qualified: true,
                        qualifiedVia: 'GROUP',
                        isTied: false,
                        groupStageKey: 31,
                        groupName: 'Grupo A',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ]),
      ),
      getMyTournamentStats: vi.fn().mockReturnValue(of(null)),
      exportMyStageStandingsPdf: vi.fn().mockReturnValue(
        of(
          new HttpResponse({
            body: new Blob(['%PDF-'], { type: 'application/pdf' }),
            headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="tablas.pdf"' }),
          }),
        ),
      ),
      exportMyBracketPdf: vi.fn().mockReturnValue(
        of(
          new HttpResponse({
            body: new Blob(['%PDF-'], { type: 'application/pdf' }),
            headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="llave.pdf"' }),
          }),
        ),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [PlayerSelfProfile],
      providers: [
        provideRouter([]),
        { provide: FinancesService, useValue: mockFinancesService },
        { provide: TournamentsService, useValue: mockTournamentsService },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerSelfProfile);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('displays KPIs including available credit and switches across Movements, Charges, and Payments tabs', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Carlos Mendoza');
    expect(el.textContent).toContain('$35.00');
    expect(el.textContent).toContain('Cargo anulado demo');
    expect(el.textContent).toContain('no afecta saldo');

    component.activeTab.set('charges');
    fixture.detectChanges();
    expect(el.textContent).toContain('Pelotas Babolat');
    expect(el.textContent).toContain('Anulado');

    component.activeTab.set('payments');
    fixture.detectChanges();
    expect(el.textContent).toContain('Pago Móvil');
    expect(el.textContent).toContain('Bs. 1,575.00');
    expect(el.textContent).toContain('52.5000');
    expect(el.textContent).toContain('$30.00');
  });

  it('SPEC-027/030: displays Tamanaco Asociación Deportiva, applies preset, and downloads PDF-only without CSV button', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).not.toContain('Club Tamanaco');
    expect(text).not.toContain('Liga de Tenis Tamanaco');
    expect(text).not.toContain('Descargar CSV');
    expect(text).toContain('Descargar PDF');

    component.applyPeriodPreset('this_month');
    const range = component.dateFilterForm.getRawValue();
    expect(mockFinancesService.getMyStatement).toHaveBeenLastCalledWith({
      fromDate: range.fromDate,
      toDate: range.toDate,
    });

    component.dateFilterForm.patchValue({ fromDate: '2026-12-01', toDate: '2026-12-31' });
    component.applyDateFilters();
    fixture.detectChanges();

    expect(mockFinancesService.getMyStatement).toHaveBeenLastCalledWith({
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
    });
    expect(fixture.nativeElement.textContent).toContain('Saldo inicial');

    component.downloadStatement();
    expect(mockFinancesService.exportMyStatement).toHaveBeenCalledWith({
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
    });
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('SPEC-030: falls back to relacion-cuenta-<num>.pdf when Content-Disposition is missing', () => {
    mockFinancesService.exportMyStatement.mockReturnValueOnce(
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

    component.downloadStatement();
    expect(downloadedName).toBe('relacion-cuenta-100010.pdf');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('invokes logout when clicking Cerrar sesión', () => {
    const btn = (fixture.nativeElement as HTMLElement).querySelector('.btn-logout') as HTMLButtonElement;
    btn.click();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('loads and displays Mis Torneos in read-only tab with self-service PDF download (SPEC-036 Esc. 5)', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    component.openTournamentsTab();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Copa Tamanaco');
    expect(el.textContent).toContain('PDF Tablas');
    expect(el.textContent).not.toContain('Guardar resultado');

    const pdfBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('PDF Tablas'),
    );
    pdfBtn?.click();
    expect(clickSpy).toHaveBeenCalledTimes(1);

    expect(el.textContent).toContain('Partidos');
    expect(el.textContent).toContain('Sets');
    expect(el.textContent).toContain('Games');
    expect(el.textContent).toContain('100.0%');
    expect(el.textContent).toContain('80.0%');

    const statsBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Mis estadísticas'),
    );
    expect(statsBtn).toBeTruthy();
    statsBtn?.click();
    fixture.detectChanges();
    expect(component.statsTourKey()).toBe(10);
    expect(mockTournamentsService.getMyTournamentStats).toHaveBeenCalledWith(10);

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
