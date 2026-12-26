import { BadRequestException } from '@nestjs/common';
import zlib from 'zlib';
import { StatementExportService } from './statement-export.service';
import type { PlayerAccountStatementDto } from '../interfaces/finance.interfaces';
import { MAX_EXPORT_ROWS } from './finances-export.service';

/**
 * Extracts readable text from FlateDecode PDFKit content streams using built-in zlib.
 */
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

    // Only parse PDF text blocks (skip embedded PNG logo image streams)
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

describe('StatementExportService (SPEC-027 PDF-only)', () => {
  let service: StatementExportService;

  const baseStatement = (
    overrides: Partial<PlayerAccountStatementDto> = {},
  ): PlayerAccountStatementDto => ({
    generatedAt: new Date('2026-12-26T12:00:00Z'),
    account: {
      accountKey: 1,
      accountNumber: 100010,
      statusAccount: 'SUSPENDED',
      balance: -10,
      creditLimit: 50,
      availableCredit: 40,
      currency: 'USD',
      lastPaymentDate: new Date('2026-12-05T12:00:00Z'),
      lastChargeDate: new Date('2026-12-06T12:00:00Z'),
      createdAt: new Date('2026-11-01T12:00:00Z'),
      updatedAt: new Date('2026-12-06T12:00:00Z'),
      player_profileKey: 10,
    },
    player: {
      profileKey: 10,
      fullName: 'Carlos Mendoza',
      docType: 'V',
      docNumber: '28100201',
      clubs: [],
    },
    delinquencyStatus: 'Moroso',
    totalPending: 10,
    period: {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      openingBalance: 40,
      closingBalance: -15.73,
      totalChargesInPeriod: 110,
      totalPaymentsInPeriod: 54.27,
      cancelledChargesCount: 1,
    },
    charges: [
      {
        chargeKey: 1,
        chargeAmount: 50,
        chargeDate: new Date('2026-12-02T12:00:00Z'),
        chargeStatus: 'PENDING',
        paidAmount: 0,
        balanceRemaining: 50,
        currency: 'USD',
        product_productKey: null,
        participation_parKey: 9,
        account_accountKey: 1,
        origin: 'participation',
        originType: 'tournament_doubles',
        originLabel: 'Torneo Dobles (50/50)',
        isDoublesSplit: true,
        description: 'Inscripción Copa Dobles',
        allocations: [],
      },
      {
        chargeKey: 2,
        chargeAmount: 40,
        chargeDate: new Date('2026-12-06T12:00:00Z'),
        chargeStatus: 'CANCELLED',
        paidAmount: 0,
        balanceRemaining: 0,
        currency: 'USD',
        product_productKey: 1,
        participation_parKey: null,
        account_accountKey: 1,
        origin: 'product',
        originType: 'product',
        originLabel: 'Producto',
        isDoublesSplit: false,
        description: 'Cargo anulado ref',
        allocations: [],
      },
    ],
    payments: [
      {
        paymentKey: 10,
        paymentAmount: 54.27,
        originalAmount: 50,
        paymentDate: new Date('2026-12-03T12:00:00Z'),
        bolivarExchange: 1.0854,
        vesEquivalent: null,
        transmitter: 'Carlos Mendoza',
        receptor: 'Liga de Tenis Tamanaco',
        badge: 'EUR',
        paymentMethod_payMetKey: 3,
        paymentMethodName: 'Efectivo',
        account_accountKey: 1,
        allocatedAmount: 50,
        unallocatedAmount: 4.27,
        allocations: [
          {
            paymentAllocationKey: 1,
            amountApplied: 50,
            payment_paymentKey: 10,
            charge_chargeKey: 1,
            chargeDescription: 'Inscripción Copa Dobles',
          },
        ],
      },
      {
        paymentKey: 11,
        paymentAmount: 20,
        originalAmount: 1050,
        paymentDate: new Date('2026-12-04T12:00:00Z'),
        bolivarExchange: 52.5,
        vesEquivalent: 1050,
        transmitter: 'Carlos Mendoza',
        receptor: 'Liga de Tenis Tamanaco',
        badge: 'VES',
        paymentMethod_payMetKey: 2,
        paymentMethodName: 'Pago Móvil',
        account_accountKey: 1,
        allocatedAmount: 20,
        unallocatedAmount: 0,
        allocations: [],
      },
    ],
    movements: [
      {
        date: new Date('2026-12-02T12:00:00Z'),
        type: 'CHARGE',
        reference: 'Cargo #1',
        description: 'Inscripción Copa Dobles',
        originLabel: 'Torneo Dobles (50/50)',
        debitUsd: 50,
        creditUsd: 0,
        runningBalance: -10,
        status: 'Pendiente',
      },
      {
        date: new Date('2026-12-03T12:00:00Z'),
        type: 'PAYMENT',
        reference: 'Pago #10',
        description: 'Pago recibido: €50.00 (EUR · tasa 1.0854)',
        originLabel: 'Efectivo',
        debitUsd: 0,
        creditUsd: 54.27,
        runningBalance: 44.27,
        status: 'Con saldo a favor',
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    service = new StatementExportService();
  });

  it('generates PDF with Liga de Tenis Tamanaco branding, 4 clean KPIs, tables, and NO internal fields', async () => {
    const file = await service.exportStatement(baseStatement());
    expect(file.contentType).toBe('application/pdf');
    expect(file.filename).toMatch(/^estado-cuenta-100010-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(file.buffer)).toBe(1);

    const text = extractPdfText(file.buffer);
    expect(text).toContain('LIGA DE TENIS TAMANACO');
    expect(text).toContain('ESTADO DE CUENTA');
    expect(text).toContain('SALDO ANTERIOR');
    expect(text).toContain('CARGOS DEL PERÍODO');
    expect(text).toContain('PAGOS DEL PERÍODO');
    expect(text).toContain('SALDO FINAL');
    expect(text).toContain('Detalle de Cargos del Período');
    expect(text).toContain('Pagos Aplicados del Período');
    expect(text).toContain('Movimientos Cronológicos');
    expect(text).toContain('1.0854');
    expect(text).toContain('52.5000');
    expect(text).toContain('Por pagar');
    expect(text).toContain('Página 1 de 1');

    // Privacy / internal data guardrails (SPEC-027 RN-3 / Scenario 4)
    expect(text).not.toContain('Suspendida');
    expect(text).not.toContain('Activa');
    expect(text).not.toContain('Cerrada');
    expect(text).not.toContain('Moroso');
    expect(text).not.toContain('MOROSO');
    expect(text).not.toContain('Al día');
    expect(text).not.toContain('Límite de Crédito');
    expect(text).not.toContain('Crédito Disponible');
    expect(text).not.toContain('Club Tamanaco');
  });

  it('paginates cleanly across multiple pages with repeated headers and page numbering', async () => {
    const manyMovements = Array.from({ length: 42 }, (_, i) => ({
      date: new Date('2026-12-01T12:00:00Z'),
      type: 'CHARGE' as const,
      reference: `Cargo #${i + 1}`,
      description: `Movimiento de torneo numero ${i + 1} con descripcion extendida`,
      originLabel: 'Torneo Singles',
      debitUsd: 10,
      creditUsd: 0,
      runningBalance: -(i + 1) * 10,
      status: 'Pendiente',
    }));

    const file = await service.exportStatement(baseStatement({ movements: manyMovements }));
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(file.buffer)).toBe(3);
    const text = extractPdfText(file.buffer);
    expect(text).toMatch(/Página 1 de [2-9]/);
    expect(text).toMatch(/Página 2 de [2-9]/);
    // Table header repeated on page breaks
    const headerCount = (text.match(/Fecha Referencia Concepto Débito Crédito Saldo/g) ?? []).length;
    expect(headerCount).toBeGreaterThanOrEqual(2);
  });

  it('generates a valid empty PDF when 0 charges/payments/movements exist', async () => {
    const file = await service.exportStatement(
      baseStatement({
        charges: [],
        payments: [],
        movements: [],
        period: {
          fromDate: null,
          toDate: null,
          openingBalance: 0,
          closingBalance: 0,
          totalChargesInPeriod: 0,
          totalPaymentsInPeriod: 0,
          cancelledChargesCount: 0,
        },
      }),
    );
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(file.buffer)).toBe(1);
    const text = extractPdfText(file.buffer);
    expect(text).toContain('Histórico completo');
    expect(text).toContain('Cuenta saldada');
    expect(text).toContain('No se registran movimientos');
  });

  it('rejects statements exceeding MAX_EXPORT_ROWS (10,000)', async () => {
    const tooMany = Array.from({ length: MAX_EXPORT_ROWS + 1 }, (_, i) => ({
      date: new Date('2026-12-01T12:00:00Z'),
      type: 'CHARGE' as const,
      reference: `Cargo #${i}`,
      description: 'Test',
      originLabel: 'Producto',
      debitUsd: 1,
      creditUsd: 0,
      runningBalance: -(i + 1),
      status: 'Pendiente',
    }));
    await expect(
      service.exportStatement(baseStatement({ movements: tooMany })),
    ).rejects.toThrow(BadRequestException);
  });
});
