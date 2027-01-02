import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FinancesService } from '../../../finances/services/finances.service';
import { PortalAccount } from './portal-account';

describe('PortalAccount (SPEC-039)', () => {
  let fixture: ComponentFixture<PortalAccount>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalAccount],
      providers: [
        {
          provide: FinancesService,
          useValue: {
            getMyStatement: () =>
              of({
                player: { profileKey: 101, fullName: 'Carlos Mendoza', docType: 'V', docNumber: '28100201' },
                account: {
                  accountKey: 1,
                  accountNumber: 100101,
                  statusAccount: 'ACTIVE',
                  balance: -25,
                  creditLimit: 50,
                  availableCredit: 25,
                },
                delinquencyStatus: 'Al día',
                totalPending: 25,
                period: {
                  fromDate: null,
                  toDate: null,
                  openingBalance: 0,
                  totalChargesInPeriod: 25,
                  totalPaymentsInPeriod: 0,
                  closingBalance: -25,
                },
                movements: [],
                charges: [],
                payments: [],
              }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalAccount);
    fixture.detectChanges();
  });

  it('renders account KPIs strictly read-only with NO PDF export or mutation buttons', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Mi Estado de Cuenta');
    expect(text).toContain('#100101');
    expect(text).not.toContain('PDF');
    expect(text).not.toContain('Registrar pago');
    expect(text).not.toContain('Generar cargo');
  });

  it('renames movement column header to Tipo and hides m.reference (TAM-3)', async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PortalAccount],
        providers: [
          {
            provide: FinancesService,
            useValue: {
              getMyStatement: () =>
                of({
                  player: { profileKey: 101, fullName: 'Carlos Mendoza', docType: 'V', docNumber: '28100201' },
                  account: {
                    accountKey: 1,
                    accountNumber: 100101,
                    statusAccount: 'ACTIVE',
                    balance: -25,
                    creditLimit: 50,
                    availableCredit: 25,
                  },
                  delinquencyStatus: 'Al día',
                  totalPending: 25,
                  period: {
                    fromDate: null,
                    toDate: null,
                    openingBalance: 0,
                    totalChargesInPeriod: 50,
                    totalPaymentsInPeriod: 25,
                    closingBalance: -25,
                  },
                  movements: [
                    {
                      date: '2026-12-01T00:00:00Z',
                      type: 'CHARGE',
                      reference: 'CHG-42',
                      description: 'Inscripción torneo',
                      originLabel: 'Torneo',
                      debitUsd: 50,
                      creditUsd: 0,
                      runningBalance: -50,
                      status: 'PENDING',
                    },
                    {
                      date: '2026-12-02T00:00:00Z',
                      type: 'PAYMENT',
                      reference: 'PAY-99',
                      description: 'Abono',
                      originLabel: 'Zelle',
                      debitUsd: 0,
                      creditUsd: 25,
                      runningBalance: -25,
                      status: 'APPLIED',
                    },
                  ],
                  charges: [],
                  payments: [],
                }),
            },
          },
        ],
      })
      .compileComponents();

    const f = TestBed.createComponent(PortalAccount);
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    const headers = Array.from(el.querySelectorAll('thead th')).map((th) => th.textContent?.trim());
    expect(headers).toContain('Tipo');
    expect(headers).not.toContain('Tipo / Ref.');

    const text = el.textContent ?? '';
    expect(text).toContain('Cargo');
    expect(text).toContain('Pago');
    expect(text).not.toContain('CHG-42');
    expect(text).not.toContain('PAY-99');
  });
});
