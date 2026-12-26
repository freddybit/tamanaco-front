import { BadRequestException } from '@nestjs/common';
import zlib from 'zlib';
import {
  FinancesExportService,
  MAX_EXPORT_ROWS,
} from './finances-export.service';
import { ChargeRepository } from '../repositories/charge.repository';
import { PaymentRepository } from '../repositories/payment.repository';

function extractPdfText(buffer: Buffer): string {
  const lines: string[] = [];
  let cursor = 0;
  while (cursor < buffer.length) {
    const streamIdx = buffer.indexOf('stream', cursor, 'latin1');
    if (streamIdx === -1) break;
    let dataStart = streamIdx + 6;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) dataStart += 1;

    const endIdx = buffer.indexOf('endstream', dataStart, 'latin1');
    if (endIdx === -1) break;

    let dataEnd = endIdx;
    while (dataEnd > dataStart && (buffer[dataEnd - 1] === 0x0a || buffer[dataEnd - 1] === 0x0d)) {
      dataEnd -= 1;
    }

    const slice = buffer.subarray(dataStart, dataEnd);
    cursor = endIdx + 9;
    let decoded: string;
    try {
      decoded = zlib.inflateSync(slice).toString('latin1');
    } catch {
      continue;
    }

    if (!decoded.includes('BT') || !decoded.includes('ET')) {
      continue;
    }

    for (const tjArray of decoded.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const parts: string[] = [];
      for (const m of tjArray[1].matchAll(/<([0-9A-Fa-f]+)>/g)) {
        const hex = m[1];
        if (hex.length % 2 !== 0) continue;
        parts.push(Buffer.from(hex, 'hex').toString('latin1'));
      }
      if (parts.length > 0) lines.push(parts.join(''));
    }
    for (const m of decoded.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
      const hex = m[1];
      if (hex.length % 2 === 0) lines.push(Buffer.from(hex, 'hex').toString('latin1'));
    }
  }
  return lines.join(' ').replace(/\s+/g, ' ');
}

function countPdfPages(buffer: Buffer): number {
  const matches = buffer.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

describe('FinancesExportService (SPEC-027 / SPEC-029 PDF-only)', () => {
  let service: FinancesExportService;
  let chargeRepo: jest.Mocked<ChargeRepository>;
  let paymentRepo: jest.Mocked<PaymentRepository>;

  const sampleCharges = [
    {
      chargeKey: 1,
      chargeAmount: '40.00',
      chargeDate: new Date('2026-12-02T12:00:00Z'),
      chargeStatus: 'PAID',
      paidAmount: '40.00',
      balanceRemaining: '0.00',
      currency: 'USD',
      product_productKey: 10,
      participation_parKey: null,
      account_accountKey: 1,
      product: { productDescription: 'Pelotas Babolat', productPrice: '40.00' },
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [
        {
          paymentAllocationKey: 1,
          amountApplied: '40.00',
          payment_paymentKey: 5,
          charge_chargeKey: 1,
          payment: { paymentMethod: { typeMethod: 'Zelle' } },
        },
      ],
    },
    {
      chargeKey: 2,
      chargeAmount: '20.00',
      chargeDate: new Date('2026-12-05T12:00:00Z'),
      chargeStatus: 'PENDING',
      paidAmount: '0.00',
      balanceRemaining: '20.00',
      currency: 'USD',
      product_productKey: null,
      participation_parKey: 99,
      account_accountKey: 1,
      participation: {
        partKey: 99,
        double_doubleKey: 7,
        tournament: { tourName: 'Copa Dobles' },
      },
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [],
    },
    {
      chargeKey: 3,
      chargeAmount: '50.00',
      chargeDate: new Date('2026-12-06T12:00:00Z'),
      chargeStatus: 'CANCELLED',
      paidAmount: '0.00',
      balanceRemaining: '0.00',
      currency: 'USD',
      product_productKey: 11,
      participation_parKey: null,
      account_accountKey: 1,
      product: { productDescription: 'Cargo cancelado', productPrice: '50.00' },
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [],
    },
  ];

  const samplePayments = [
    {
      paymentKey: 5,
      paymentAmount: '50.00',
      originalAmount: '2625.00',
      paymentDate: new Date('2026-12-05T12:00:00Z'),
      bolivarExchange: '52.5000',
      transmitter: 'Carlos Mendoza',
      receptor: 'Liga de Tenis Tamanaco',
      badge: 'VES',
      paymentMethod_payMetKey: 2,
      paymentMethod: { typeMethod: 'Pago Móvil' },
      account_accountKey: 1,
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [
        {
          paymentAllocationKey: 1,
          amountApplied: '20.00',
          payment_paymentKey: 5,
          charge_chargeKey: 1,
          charge: {
            product_productKey: 10,
            product: { productDescription: 'Cargo A' },
          },
        },
      ],
    },
    {
      paymentKey: 6,
      paymentAmount: '54.27',
      originalAmount: '50.00',
      paymentDate: new Date('2026-12-06T12:00:00Z'),
      bolivarExchange: '1.0854',
      transmitter: 'Carlos Mendoza',
      receptor: 'Liga de Tenis Tamanaco',
      badge: 'EUR',
      paymentMethod_payMetKey: 3,
      paymentMethod: { typeMethod: 'Efectivo' },
      account_accountKey: 1,
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [],
    },
  ];

  beforeEach(() => {
    chargeRepo = {
      countByFilters: jest.fn().mockResolvedValue(sampleCharges.length),
      findAll: jest.fn().mockResolvedValue(sampleCharges),
    } as unknown as jest.Mocked<ChargeRepository>;

    paymentRepo = {
      countByFilters: jest.fn().mockResolvedValue(samplePayments.length),
      findAll: jest.fn().mockResolvedValue(samplePayments),
    } as unknown as jest.Mocked<PaymentRepository>;

    service = new FinancesExportService(chargeRepo, paymentRepo);
  });

  it('exports charges as PDF with unified SPEC-029 header/footer and net totals excluding CANCELLED', async () => {
    const file = await service.exportCharges({ format: 'pdf', origin: 'doubles' });
    expect(file.contentType).toBe('application/pdf');
    expect(file.filename).toMatch(/^cargos-tamanaco-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(file.buffer)).toBe(1);

    const text = extractPdfText(file.buffer);
    expect(text).not.toContain('LIGA DE TENIS TAMANACO');
    expect(text).not.toContain('Gestión de Torneos de Tenis Amateur');
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).toContain('Gestión de Torneos de Tenis');
    expect(text).toContain('REPORTE DE CARGOS');
    expect(text).toContain('Torneo Dobles (50/50)');
    expect(text).toContain('TOTALES (sin anulados)');
    expect(text).toContain('$60.00'); // 40 + 20 (excludes 50 cancelled)
    expect(text).not.toContain('Club Tamanaco');
  });

  it('exports payments as PDF with unified SPEC-029 header/footer, multi-currency 4-decimal rates and Detalle de Imputaciones', async () => {
    const file = await service.exportPayments({ format: 'pdf' });
    expect(file.contentType).toBe('application/pdf');
    expect(file.filename).toMatch(/^pagos-tamanaco-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(file.buffer)).toBe(1);

    const text = extractPdfText(file.buffer);
    expect(text).not.toContain('LIGA DE TENIS TAMANACO');
    expect(text).not.toContain('Gestión de Torneos de Tenis Amateur');
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).toContain('Gestión de Torneos de Tenis');
    expect(text).toContain('REPORTE DE PAGOS');
    expect(text).toContain('52.5000');
    expect(text).toContain('1.0854');
    expect(text).toContain('Detalle de Imputaciones');
    expect(text).toContain('$104.27');
    expect(text).not.toContain('Club Tamanaco');
  });

  it('returns valid empty PDFs when 0 rows match', async () => {
    chargeRepo.countByFilters.mockResolvedValue(0);
    chargeRepo.findAll.mockResolvedValue([]);
    const chargesPdf = await service.exportCharges({ format: 'pdf' });
    expect(chargesPdf.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(chargesPdf.buffer)).toBe(1);
    expect(extractPdfText(chargesPdf.buffer)).toContain('No se encontraron cargos');

    paymentRepo.countByFilters.mockResolvedValue(0);
    paymentRepo.findAll.mockResolvedValue([]);
    const paymentsPdf = await service.exportPayments({ format: 'pdf' });
    expect(paymentsPdf.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(paymentsPdf.buffer)).toBe(1);
    expect(extractPdfText(paymentsPdf.buffer)).toContain('No se encontraron pagos');
  });

  it('rejects PDF exports exceeding MAX_EXPORT_ROWS (10,000)', async () => {
    chargeRepo.countByFilters.mockResolvedValue(MAX_EXPORT_ROWS + 1);
    await expect(service.exportCharges({ format: 'pdf' })).rejects.toThrow(
      BadRequestException,
    );
    expect(chargeRepo.findAll).not.toHaveBeenCalled();

    paymentRepo.countByFilters.mockResolvedValue(MAX_EXPORT_ROWS + 1);
    await expect(service.exportPayments({ format: 'pdf' })).rejects.toThrow(
      BadRequestException,
    );
    expect(paymentRepo.findAll).not.toHaveBeenCalled();
  });
});
