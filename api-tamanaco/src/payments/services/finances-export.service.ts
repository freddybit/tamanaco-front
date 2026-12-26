import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { ChargeRepository, ChargeFilters } from '../repositories/charge.repository';
import { PaymentRepository, PaymentFilters } from '../repositories/payment.repository';
import { ChargesExportQueryDto } from '../dto/charges-query.dto';
import { PaymentsExportQueryDto } from '../dto/payments-query.dto';
import type {
  ChargeDetailDto,
  PaymentDetailDto,
} from '../interfaces/finance.interfaces';
import { mapChargeDetail, mapPaymentDetail } from '../utils/finance-mapper.util';
import { fromCents, toCents } from '../utils/money.util';
import {
  formatUtcDateDisplay,
  formatUtcDateIso,
  parseDateRange,
} from '../utils/date-range.util';
import {
  drawKpiRow,
  drawLeagueFooters,
  drawLeagueHeader,
  drawPdfTable,
  formatOriginalCurrency,
  formatRate,
  formatUsd,
  PDF_COLORS,
  PdfDoc,
  PdfLayoutState,
  PdfTableRow,
  sanitizeDownloadFilename,
} from '../utils/pdf-layout.util';

export const MAX_EXPORT_ROWS = 10_000;

export interface ExportFileResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

const CHARGE_STATUS_LABEL_ES: Record<string, string> = {
  PENDING: 'Pendiente',
  PARTIAL: 'Abonado',
  PAID: 'Pagado',
  CANCELLED: 'Anulado',
};

const CHARGE_ORIGIN_FILTER_ES: Record<string, string> = {
  product: 'Producto',
  participation: 'Inscripción Torneo',
  singles: 'Torneo Singles',
  doubles: 'Torneo Dobles (50/50)',
};

function chargeStatusColor(status: string): string {
  if (status === 'PAID') return PDF_COLORS.green;
  if (status === 'PARTIAL') return PDF_COLORS.amber;
  if (status === 'CANCELLED') return PDF_COLORS.subtle;
  return PDF_COLORS.red;
}

function formatPlayerLabel(dto: ChargeDetailDto | PaymentDetailDto): string {
  const name = dto.player?.fullName ?? `Cuenta #${dto.account_accountKey}`;
  const acc = dto.accountNumber ?? dto.account_accountKey;
  return `${name}\nCuenta #${acc}`;
}

function formatChargeAllocationsSummary(charge: ChargeDetailDto): string {
  if (!charge.allocations || charge.allocations.length === 0) return '—';
  return charge.allocations
    .map((a) => `Pago #${a.payment_paymentKey}: ${formatUsd(a.amountApplied)}`)
    .join('\n');
}

function formatPaymentAllocationsSummary(payment: PaymentDetailDto): string {
  const parts = (payment.allocations ?? []).map(
    (a) => `Cargo #${a.charge_chargeKey}: ${formatUsd(a.amountApplied)}`,
  );
  if (payment.unallocatedAmount > 0) {
    parts.push(`A favor: ${formatUsd(payment.unallocatedAmount)}`);
  }
  return parts.length > 0 ? parts.join('\n') : '—';
}

function buildPeriodLabel(fromDate?: string, toDate?: string): string {
  if (!fromDate && !toDate) return 'Período: Histórico completo';
  const from = fromDate ? formatUtcDateDisplay(fromDate) : 'Inicio';
  const to = toDate ? formatUtcDateDisplay(toDate) : 'Actualidad';
  return `Período: ${from} — ${to}`;
}

function drawFilterStrip(
  doc: PdfDoc,
  state: PdfLayoutState,
  text: string,
): void {
  const height = Math.max(20, doc.heightOfString(text, { width: state.contentWidth - 16 }) + 10);
  doc
    .roundedRect(state.margin, state.y, state.contentWidth, height, 3)
    .fillAndStroke(PDF_COLORS.totalBg, PDF_COLORS.border);
  doc
    .fillColor(PDF_COLORS.navy)
    .font('Helvetica')
    .fontSize(7.5)
    .text(text, state.margin + 8, state.y + 5, { width: state.contentWidth - 16 });
  state.y += height + 10;
}

@Injectable()
export class FinancesExportService {
  constructor(
    private readonly chargeRepository: ChargeRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  async exportCharges(query: ChargesExportQueryDto): Promise<ExportFileResult> {
    const range = parseDateRange(query.fromDate, query.toDate);
    const filters: ChargeFilters = {
      accountKey: query.accountKey,
      chargeStatus: query.chargeStatus,
      origin: query.origin,
      fromDate: range.fromDate,
      toDate: range.toDate,
    };

    const totalRows = await this.chargeRepository.countByFilters(filters);
    if (totalRows > MAX_EXPORT_ROWS) {
      throw new BadRequestException(
        `La exportación supera el límite máximo de ${MAX_EXPORT_ROWS.toLocaleString('en-US')} filas (${totalRows.toLocaleString('en-US')} encontradas). Acota los filtros e intenta nuevamente.`,
      );
    }

    const entities = await this.chargeRepository.findAll(filters);
    const rows = entities.map((c) => mapChargeDetail(c, true));
    const dateStamp = formatUtcDateIso(new Date());
    const buffer = await this.buildChargesPdf(rows, query);

    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(`cargos-tamanaco-${dateStamp}`, 'pdf'),
    };
  }

  async exportPayments(query: PaymentsExportQueryDto): Promise<ExportFileResult> {
    const range = parseDateRange(query.fromDate, query.toDate);
    const filters: PaymentFilters = {
      accountKey: query.accountKey,
      paymentMethodKey: query.paymentMethodKey,
      badge: query.badge,
      fromDate: range.fromDate,
      toDate: range.toDate,
    };

    const totalRows = await this.paymentRepository.countByFilters(filters);
    if (totalRows > MAX_EXPORT_ROWS) {
      throw new BadRequestException(
        `La exportación supera el límite máximo de ${MAX_EXPORT_ROWS.toLocaleString('en-US')} filas (${totalRows.toLocaleString('en-US')} encontradas). Acota los filtros e intenta nuevamente.`,
      );
    }

    const entities = await this.paymentRepository.findAll(filters);
    const rows = entities.map((p) => mapPaymentDetail(p, true));
    const dateStamp = formatUtcDateIso(new Date());
    const buffer = await this.buildPaymentsPdf(rows, query);

    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(`pagos-tamanaco-${dateStamp}`, 'pdf'),
    };
  }

  private buildChargesPdf(
    rows: ChargeDetailDto[],
    query: ChargesExportQueryDto,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const margin = 36;
      const doc = new PDFDocument({
        size: 'LETTER',
        layout: 'landscape',
        margin,
        bufferPages: true,
      }) as unknown as PdfDoc;

      const chunks: Buffer[] = [];
      (doc as unknown as NodeJS.EventEmitter).on('data', (chunk: Buffer) =>
        chunks.push(chunk),
      );
      (doc as unknown as NodeJS.EventEmitter).on('end', () =>
        resolve(Buffer.concat(chunks)),
      );
      (doc as unknown as NodeJS.EventEmitter).on('error', reject);

      const contentWidth = doc.page.width - margin * 2; // 720pt
      let y = drawLeagueHeader(doc, {
        title: 'REPORTE DE CARGOS',
        periodText: buildPeriodLabel(query.fromDate, query.toDate),
        issuedAt: formatUtcDateDisplay(new Date()),
        margin,
      });

      const state: PdfLayoutState = { y, margin, contentWidth };
      const filterParts: string[] = [];
      if (query.accountKey) filterParts.push(`Cuenta #${query.accountKey}`);
      if (query.chargeStatus) {
        filterParts.push(
          `Estado: ${CHARGE_STATUS_LABEL_ES[query.chargeStatus] ?? query.chargeStatus}`,
        );
      }
      if (query.origin) {
        filterParts.push(
          `Origen: ${CHARGE_ORIGIN_FILTER_ES[query.origin] ?? query.origin}`,
        );
      }
      drawFilterStrip(
        doc,
        state,
        `Filtros aplicados: ${filterParts.length > 0 ? filterParts.join('  ·  ') : 'Todos los cargos'}`,
      );

      let activeCount = 0;
      let cancelledCount = 0;
      let netAmountCents = 0;
      let netPaidCents = 0;
      let netRemainingCents = 0;

      const tableRows: PdfTableRow[] = rows.map((r) => {
        const isCancelled = r.chargeStatus === 'CANCELLED';
        if (isCancelled) {
          cancelledCount += 1;
        } else {
          activeCount += 1;
          netAmountCents += toCents(r.chargeAmount);
          netPaidCents += toCents(r.paidAmount);
          netRemainingCents += toCents(r.balanceRemaining);
        }
        return {
          muted: isCancelled,
          cells: [
            formatUtcDateDisplay(r.chargeDate),
            formatPlayerLabel(r),
            r.originLabel,
            r.description,
            formatUsd(r.chargeAmount),
            formatUsd(r.paidAmount),
            formatUsd(r.balanceRemaining),
            {
              text: CHARGE_STATUS_LABEL_ES[r.chargeStatus] ?? r.chargeStatus,
              color: chargeStatusColor(r.chargeStatus),
              bold: !isCancelled,
            },
            formatChargeAllocationsSummary(r),
          ],
        };
      });

      state.y = drawKpiRow(
        doc,
        state.y,
        [
          {
            label: 'Cargos Listados',
            value: String(rows.length),
            subtitle:
              cancelledCount > 0
                ? `${activeCount} activos · ${cancelledCount} anulados`
                : `${activeCount} activos`,
            accentColor: PDF_COLORS.navy,
          },
          {
            label: 'Facturado Neto (USD)',
            value: formatUsd(fromCents(netAmountCents)),
            subtitle: 'Excluye cargos anulados',
            accentColor: PDF_COLORS.royal,
          },
          {
            label: 'Abonado Neto (USD)',
            value: formatUsd(fromCents(netPaidCents)),
            subtitle: 'Pagos imputados',
            accentColor: PDF_COLORS.green,
            valueColor: PDF_COLORS.green,
          },
          {
            label: 'Pendiente Neto (USD)',
            value: formatUsd(fromCents(netRemainingCents)),
            subtitle: 'Por cobrar',
            accentColor: netRemainingCents > 0 ? PDF_COLORS.red : PDF_COLORS.green,
            valueColor: netRemainingCents > 0 ? PDF_COLORS.red : PDF_COLORS.green,
          },
        ],
        margin,
      );

      // 60+126+88+122+60+60+60+56+88 = 720
      drawPdfTable(doc, state, {
        title: 'Detalle de Cargos',
        columns: [
          { header: 'Fecha', width: 60 },
          { header: 'Cuenta / Jugador', width: 126 },
          { header: 'Origen', width: 88 },
          { header: 'Concepto', width: 122 },
          { header: 'Monto', width: 60, align: 'right' },
          { header: 'Abonado', width: 60, align: 'right' },
          { header: 'Pendiente', width: 60, align: 'right' },
          { header: 'Estado', width: 56, align: 'center' },
          { header: 'Imputaciones', width: 88 },
        ],
        rows: tableRows,
        emptyMessage: 'No se encontraron cargos con los filtros seleccionados.',
        totalRow:
          tableRows.length > 0
            ? {
                bold: true,
                cells: [
                  '',
                  '',
                  '',
                  'TOTALES (sin anulados)',
                  formatUsd(fromCents(netAmountCents)),
                  formatUsd(fromCents(netPaidCents)),
                  formatUsd(fromCents(netRemainingCents)),
                  '',
                  '',
                ],
              }
            : undefined,
      });

      drawLeagueFooters(doc, margin);
      (doc as unknown as { end: () => void }).end();
    });
  }

  private buildPaymentsPdf(
    rows: PaymentDetailDto[],
    query: PaymentsExportQueryDto,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const margin = 36;
      const doc = new PDFDocument({
        size: 'LETTER',
        layout: 'landscape',
        margin,
        bufferPages: true,
      }) as unknown as PdfDoc;

      const chunks: Buffer[] = [];
      (doc as unknown as NodeJS.EventEmitter).on('data', (chunk: Buffer) =>
        chunks.push(chunk),
      );
      (doc as unknown as NodeJS.EventEmitter).on('end', () =>
        resolve(Buffer.concat(chunks)),
      );
      (doc as unknown as NodeJS.EventEmitter).on('error', reject);

      const contentWidth = doc.page.width - margin * 2; // 720pt
      let y = drawLeagueHeader(doc, {
        title: 'REPORTE DE PAGOS',
        periodText: buildPeriodLabel(query.fromDate, query.toDate),
        issuedAt: formatUtcDateDisplay(new Date()),
        margin,
      });

      const state: PdfLayoutState = { y, margin, contentWidth };
      const filterParts: string[] = [];
      if (query.accountKey) filterParts.push(`Cuenta #${query.accountKey}`);
      if (query.paymentMethodKey) filterParts.push(`Método #${query.paymentMethodKey}`);
      if (query.badge) filterParts.push(`Divisa: ${query.badge}`);
      drawFilterStrip(
        doc,
        state,
        `Filtros aplicados: ${filterParts.length > 0 ? filterParts.join('  ·  ') : 'Todos los pagos'}`,
      );

      let totalAmountCents = 0;
      let totalAllocatedCents = 0;
      let totalUnallocatedCents = 0;
      const allocationRows: PdfTableRow[] = [];

      const tableRows: PdfTableRow[] = rows.map((r) => {
        totalAmountCents += toCents(r.paymentAmount);
        totalAllocatedCents += toCents(r.allocatedAmount);
        totalUnallocatedCents += toCents(r.unallocatedAmount);

        for (const alloc of r.allocations ?? []) {
          allocationRows.push({
            cells: [
              `#${r.paymentKey}`,
              formatUtcDateDisplay(r.paymentDate),
              r.player?.fullName ?? `Cuenta #${r.account_accountKey}`,
              `#${alloc.charge_chargeKey}`,
              alloc.chargeDescription ?? `Cargo #${alloc.charge_chargeKey}`,
              formatUsd(alloc.amountApplied),
            ],
          });
        }

        return {
          cells: [
            formatUtcDateDisplay(r.paymentDate),
            formatPlayerLabel(r),
            r.paymentMethodName ?? '—',
            `${formatOriginalCurrency(r.originalAmount, r.badge)} (${r.badge})`,
            formatRate(r.bolivarExchange, r.badge),
            {
              text: formatUsd(r.paymentAmount),
              color: PDF_COLORS.green,
              bold: true,
            },
            formatPaymentAllocationsSummary(r),
            `${r.transmitter} -> ${r.receptor}`,
          ],
        };
      });

      state.y = drawKpiRow(
        doc,
        state.y,
        [
          {
            label: 'Pagos Listados',
            value: String(rows.length),
            subtitle: `${allocationRows.length} imputación(es)`,
            accentColor: PDF_COLORS.navy,
          },
          {
            label: 'Total Recaudado (USD)',
            value: formatUsd(fromCents(totalAmountCents)),
            subtitle: 'Monto contable convertido',
            accentColor: PDF_COLORS.green,
            valueColor: PDF_COLORS.green,
          },
          {
            label: 'Total Imputado (USD)',
            value: formatUsd(fromCents(totalAllocatedCents)),
            subtitle: 'Aplicado a cargos',
            accentColor: PDF_COLORS.royal,
          },
          {
            label: 'Saldo a Favor (USD)',
            value: formatUsd(fromCents(totalUnallocatedCents)),
            subtitle: 'Disponible en cuentas',
            accentColor: PDF_COLORS.tennis,
          },
        ],
        margin,
      );

      // 58+122+80+76+52+66+122+144 = 720
      drawPdfTable(doc, state, {
        title: 'Detalle de Pagos',
        columns: [
          { header: 'Fecha', width: 58 },
          { header: 'Cuenta / Jugador', width: 122 },
          { header: 'Método', width: 80 },
          { header: 'Recibido', width: 76, align: 'right' },
          { header: 'Tasa', width: 52, align: 'right' },
          { header: 'Abonado USD', width: 66, align: 'right' },
          { header: 'Imputado / A favor', width: 122 },
          { header: 'Emisor -> Receptor', width: 144 },
        ],
        rows: tableRows,
        emptyMessage: 'No se encontraron pagos con los filtros seleccionados.',
        totalRow:
          tableRows.length > 0
            ? {
                bold: true,
                cells: [
                  '',
                  '',
                  '',
                  'TOTALES',
                  '',
                  { text: formatUsd(fromCents(totalAmountCents)), color: PDF_COLORS.green },
                  `Imputado: ${formatUsd(fromCents(totalAllocatedCents))}\nA favor: ${formatUsd(fromCents(totalUnallocatedCents))}`,
                  '',
                ],
              }
            : undefined,
      });

      if (allocationRows.length > 0) {
        // 58+70+170+64+266+92 = 720
        drawPdfTable(doc, state, {
          title: 'Detalle de Imputaciones',
          columns: [
            { header: 'Pago', width: 58 },
            { header: 'Fecha', width: 70 },
            { header: 'Jugador', width: 170 },
            { header: 'Cargo', width: 64 },
            { header: 'Concepto del Cargo', width: 266 },
            { header: 'Imputado (USD)', width: 92, align: 'right' },
          ],
          rows: allocationRows,
          emptyMessage: 'No hay imputaciones asociadas a estos pagos.',
        });
      }

      drawLeagueFooters(doc, margin);
      (doc as unknown as { end: () => void }).end();
    });
  }
}
