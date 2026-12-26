import { BadRequestException } from '@nestjs/common';
import zlib from 'zlib';
import { StatementExportService } from './statement-export.service';
import type { PlayerAccountStatementDto } from '../interfaces/finance.interfaces';
import { mapPlayerBrief } from '../utils/finance-mapper.util';
import type { Player } from '../../players/entities/player.entity';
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

    const winAnsiDecoder = new TextDecoder('windows-1252');
    for (const tjArray of decoded.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const parts: string[] = [];
      for (const m of tjArray[1].matchAll(/<([0-9A-Fa-f]+)>/g)) {
        const hex = m[1];
        if (hex.length % 2 !== 0) continue;
        parts.push(winAnsiDecoder.decode(Buffer.from(hex, 'hex')));
      }
      if (parts.length > 0) lines.push(parts.join(''));
    }
    for (const m of decoded.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
      const hex = m[1];
      if (hex.length % 2 === 0) lines.push(winAnsiDecoder.decode(Buffer.from(hex, 'hex')));
    }
  }
  return lines.join(' ').replace(/\s+/g, ' ');
}

function countPdfPages(buffer: Buffer): number {
  const matches = buffer.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

function extractPdfStreamsText(buffer: Buffer): string {
  const streams: string[] = [];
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
    try {
      const decoded = zlib.inflateSync(slice).toString('latin1');
      if (decoded.includes('BT') && decoded.includes('ET')) {
        streams.push(decoded);
      }
    } catch {
      continue;
    }
  }
  return streams.join('\n');
}

function hasFillColorBeforeText(stream: string, targetHex: string, textMarker: string): boolean {
  const rTarget = parseInt(targetHex.slice(1, 3), 16) / 255;
  const gTarget = parseInt(targetHex.slice(3, 5), 16) / 255;
  const bTarget = parseInt(targetHex.slice(5, 7), 16) / 255;

  const markerHex = Buffer.from(textMarker, 'latin1').toString('hex').toUpperCase();
  const markerIdx = stream.toUpperCase().indexOf(markerHex);
  if (markerIdx === -1) return false;

  const before = stream.slice(Math.max(0, markerIdx - 250), markerIdx);
  const matches = [...before.matchAll(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:scn|rg)/g)];
  if (matches.length === 0) return false;

  const last = matches[matches.length - 1];
  const r = Number(last[1]);
  const g = Number(last[2]);
  const b = Number(last[3]);
  return (
    Math.abs(r - rTarget) < 0.01 &&
    Math.abs(g - gTarget) < 0.01 &&
    Math.abs(b - bTarget) < 0.01
  );
}

describe('StatementExportService (SPEC-029 PDF-only)', () => {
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
      clubs: ['Club Secreto No Visible'],
      phone: '+58 412-5551234',
      email: 'carlos.mendoza@tamanaco.test',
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
      {
        paymentKey: 12,
        paymentAmount: 15,
        originalAmount: 15,
        paymentDate: new Date('2026-12-05T12:00:00Z'),
        bolivarExchange: 1,
        vesEquivalent: null,
        transmitter: 'Carlos Mendoza',
        receptor: 'Liga de Tenis Tamanaco',
        badge: 'USD',
        paymentMethod_payMetKey: 1,
        paymentMethodName: 'Zelle',
        account_accountKey: 1,
        allocatedAmount: 15,
        unallocatedAmount: 0,
        allocations: [
          {
            paymentAllocationKey: 2,
            amountApplied: 15,
            payment_paymentKey: 12,
            charge_chargeKey: 1,
            chargeDescription: 'Inscripción Copa Dobles',
          },
        ],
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
      {
        date: new Date('2026-12-05T12:00:00Z'),
        type: 'PAYMENT',
        reference: 'Pago #12',
        description: 'Pago recibido: $15.00 (USD)',
        originLabel: 'Zelle',
        debitUsd: 0,
        creditUsd: 15,
        runningBalance: 59.27,
        status: 'Aplicado',
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    service = new StatementExportService();
  });

  it('generates RELACIÓN DE CUENTA PDF with contact card, USDT KPIs/tables, new order, no $, no refs, and updated header/footer', async () => {
    const file = await service.exportStatement(baseStatement());
    expect(file.contentType).toBe('application/pdf');
    expect(file.filename).toMatch(/^relacion-cuenta-100010-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(countPdfPages(file.buffer)).toBe(1);

    const text = extractPdfText(file.buffer);
    // Title & inverted header without institutional text
    expect(text).toContain('RELACIÓN DE CUENTA');
    expect(text).not.toContain('ESTADO DE CUENTA');
    expect(text).not.toContain('LIGA DE TENIS TAMANACO');
    expect(text).not.toContain('Liga de Tenis Tamanaco');
    expect(text).not.toContain('Gestión de Torneos de Tenis Amateur');

    // Contact card shows phone & email and omits clubs
    expect(text).toContain('+58 412-5551234');
    expect(text).toContain('carlos.mendoza@tamanaco.test');
    expect(text).not.toContain('Club Secreto No Visible');

    // 4 clean KPI cards in USDT without $
    expect(text).toContain('SALDO ANTERIOR');
    expect(text).toContain('40.00 USDT');
    expect(text).toContain('CARGOS DEL PERÍODO');
    expect(text).toContain('110.00 USDT');
    expect(text).toContain('PAGOS DEL PERÍODO');
    expect(text).toContain('54.27 USDT');
    expect(text).toContain('SALDO FINAL');
    expect(text).toContain('15.73 USDT');
    expect(text).toContain('Por pagar');

    // Zero dollar signs anywhere in Relación de Cuenta PDF
    expect(text).not.toContain('$');

    // Table order: Movimientos Cronológicos -> Asignaciones -> Pagos aplicados
    const movIdx = text.indexOf('Movimientos Cronológicos');
    const asigIdx = text.indexOf('Asignaciones');
    const pagosIdx = text.indexOf('Pagos aplicados');
    expect(movIdx).toBeGreaterThan(-1);
    expect(asigIdx).toBeGreaterThan(movIdx);
    expect(pagosIdx).toBeGreaterThan(asigIdx);
    expect(text).not.toContain('Detalle de Cargos del Período');
    expect(text).not.toContain('Pagos Aplicados del Período');

    // Headers with (USDT) and no reference columns/keys
    expect(text).toContain('Débito (USDT)');
    expect(text).toContain('Crédito (USDT)');
    expect(text).toContain('Saldo (USDT)');
    expect(text).toContain('Monto (USDT)');
    expect(text).toContain('Abonado (USDT)');
    expect(text).toContain('Pendiente (USDT)');
    expect(text).not.toContain('Referencia');
    expect(text).not.toContain('Ref. / Método');
    expect(text).not.toContain('#10 ·');
    expect(text).not.toContain('#11 ·');
    expect(text).not.toContain('#12 ·');

    // Multi-currency symbols retained for VES/EUR, plain amount for USD
    expect(text).toContain('1.0854');
    expect(text).toContain('52.5000');
    expect(text).toContain('Bs. 1,050.00 (VES)');
    expect(text).toContain('€50.00 (EUR)');
    expect(text).toContain('15.00 (USD)');
    expect(text).toContain('50.00 USDT');
    expect(text).toContain('Saldo a favor: 4.27 USDT');
    expect(text).toContain('Pago recibido: 15.00 (USD)');

    // New footer
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).toContain('Gestión Torneos de Tenis');
    expect(text).toContain('Página 1 de 1');

    // Privacy / internal data guardrails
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

  it('maps primary phone and email deterministically in mapPlayerBrief', () => {
    const mapped = mapPlayerBrief({
      profileKey: 7,
      firstName: 'Ana',
      secondName: null,
      firstLastname: 'Pérez',
      secondLastname: null,
      identityDocument: { type: 'V', docNumber: '12345678' },
      playerClubs: [{ club: { clubName: 'Club A' } }],
      phones: [
        { phoneKey: 2, areaCode: '+58', operatorCode: '414', phoneNumber: '2222222' },
        { phoneKey: 1, areaCode: '+58', operatorCode: '412', phoneNumber: '1111111' },
      ],
      emails: [
        { emailKey: 2, address: 'second@tamanaco.test' },
        { emailKey: 1, address: ' first@tamanaco.test ' },
      ],
    } as unknown as Player);

    expect(mapped.phone).toBe('+58 412-1111111');
    expect(mapped.email).toBe('first@tamanaco.test');
    expect(mapped.clubs).toEqual(['Club A']);

    const empty = mapPlayerBrief(null);
    expect(empty.phone).toBeNull();
    expect(empty.email).toBeNull();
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
    expect(countPdfPages(file.buffer)).toBeGreaterThanOrEqual(2);
    const text = extractPdfText(file.buffer);
    expect(text).toMatch(/Página 1 de [2-9]/);
    expect(text).toMatch(/Página 2 de [2-9]/);
    // Table header repeated on page breaks (without Referencia column)
    const headerCount = (
      text.match(/Fecha Concepto Débito \(USDT\) Crédito \(USDT\) Saldo \(USDT\)/g) ?? []
    ).length;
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

  it('colors Saldo Final KPI card red (#B91C1C) when closing balance is negative and blue (#1D4ED8) when non-negative', async () => {
    const negativeFile = await service.exportStatement(
      baseStatement({
        period: {
          fromDate: '2026-12-01',
          toDate: '2026-12-31',
          openingBalance: 0,
          closingBalance: -15.73,
          totalChargesInPeriod: 50,
          totalPaymentsInPeriod: 34.27,
          cancelledChargesCount: 0,
        },
      }),
    );
    const negStream = extractPdfStreamsText(negativeFile.buffer);
    expect(hasFillColorBeforeText(negStream, '#B91C1C', '15.73 USDT')).toBe(true);

    const positiveFile = await service.exportStatement(
      baseStatement({
        period: {
          fromDate: '2026-12-01',
          toDate: '2026-12-31',
          openingBalance: 0,
          closingBalance: 25,
          totalChargesInPeriod: 20,
          totalPaymentsInPeriod: 45,
          cancelledChargesCount: 0,
        },
      }),
    );
    const posStream = extractPdfStreamsText(positiveFile.buffer);
    expect(hasFillColorBeforeText(posStream, '#1D4ED8', '25.00 USDT')).toBe(true);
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
