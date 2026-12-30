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
});
