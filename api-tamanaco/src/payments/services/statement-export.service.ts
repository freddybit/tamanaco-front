import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import type {
  AccountMovementDto,
  PaymentDetailDto,
  PlayerAccountStatementDto,
} from '../interfaces/finance.interfaces';
import { formatUtcDateDisplay, formatUtcDateIso } from '../utils/date-range.util';
import { fromCents, toCents } from '../utils/money.util';
import {
  drawKpiRow,
  drawLeagueFooters,
  drawLeagueHeader,
  drawPdfTable,
  formatOriginalCurrency,
  formatRate,
  formatUsd,
  formatUsdAbs,
  PDF_COLORS,
  PdfDoc,
  PdfLayoutState,
  PdfTableRow,
  sanitizeDownloadFilename,
} from '../utils/pdf-layout.util';
import { ExportFileResult, MAX_EXPORT_ROWS } from './finances-export.service';

const MOVEMENT_TYPE_LABELS: Record<AccountMovementDto['type'], string> = {
  CHARGE: 'Cargo',
  PAYMENT: 'Pago',
  CHARGE_CANCELLED: 'Anulado',
};

const CHARGE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  PARTIAL: 'Abonado',
  PAID: 'Pagado',
  CANCELLED: 'Anulado',
};

function chargeStatusColor(status: string): string {
  if (status === 'PAID') return PDF_COLORS.green;
  if (status === 'PARTIAL') return PDF_COLORS.amber;
  if (status === 'CANCELLED') return PDF_COLORS.subtle;
  return PDF_COLORS.red;
}

function buildPaymentDestination(payment: PaymentDetailDto): string {
  const parts = (payment.allocations ?? []).map((a) => {
    const label = a.chargeDescription ? ` (${a.chargeDescription})` : '';
    return `Cargo #${a.charge_chargeKey}${label}: ${formatUsd(a.amountApplied)}`;
  });
  if (payment.unallocatedAmount > 0) {
    parts.push(`Saldo a favor: ${formatUsd(payment.unallocatedAmount)}`);
  }
  return parts.length > 0 ? parts.join('\n') : 'Aplicado en cuenta';
}

function describeBalance(balance: number): { label: string; color: string } {
  if (balance > 0) return { label: 'Saldo a favor', color: PDF_COLORS.green };
  if (balance < 0) return { label: 'Por pagar', color: PDF_COLORS.red };
  return { label: 'Cuenta saldada', color: PDF_COLORS.royal };
}

function describeOpeningBalance(balance: number): string {
  if (balance > 0) return 'A favor al inicio';
  if (balance < 0) return 'Pendiente al inicio';
  return 'Sin saldo anterior';
}

@Injectable()
export class StatementExportService {
  async exportStatement(
    statement: PlayerAccountStatementDto,
  ): Promise<ExportFileResult> {
    if (statement.movements.length > MAX_EXPORT_ROWS) {
      throw new BadRequestException(
        `El estado de cuenta supera el límite máximo de ${MAX_EXPORT_ROWS.toLocaleString('en-US')} movimientos (${statement.movements.length.toLocaleString('en-US')}). Acota el rango de fechas e intenta nuevamente.`,
      );
    }

    const dateStamp = formatUtcDateIso(new Date());
    const baseName = `estado-cuenta-${statement.account.accountNumber}-${dateStamp}`;
    const buffer = await this.buildPdfBuffer(statement);

    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(baseName, 'pdf'),
    };
  }

  private buildPdfBuffer(statement: PlayerAccountStatementDto): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const margin = 40;
      const doc = new PDFDocument({
        size: 'LETTER',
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

      const contentWidth = doc.page.width - margin * 2; // 532pt

      const periodText =
        statement.period.fromDate || statement.period.toDate
          ? `Período: ${statement.period.fromDate ? formatUtcDateDisplay(statement.period.fromDate) : 'Inicio'} — ${statement.period.toDate ? formatUtcDateDisplay(statement.period.toDate) : 'Actualidad'}`
          : 'Período: Histórico completo';

      const afterHeaderY = drawLeagueHeader(doc, {
        title: 'ESTADO DE CUENTA',
        periodText,
        issuedAt: formatUtcDateDisplay(statement.generatedAt),
        margin,
      });

      // Clean holder card: NO statusAccount, NO delinquencyStatus, NO Club Tamanaco fallback
      const cardHeight = 46;
      doc
        .roundedRect(margin, afterHeaderY, contentWidth, cardHeight, 4)
        .fillAndStroke(PDF_COLORS.cardBg, PDF_COLORS.border);
      doc.rect(margin, afterHeaderY, 4, cardHeight).fill(PDF_COLORS.navy);

      doc
        .fillColor(PDF_COLORS.ink)
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .text(statement.player.fullName, margin + 14, afterHeaderY + 9, {
          width: contentWidth - 150,
          ellipsis: true,
        });

      const metaParts: string[] = [];
      if (statement.player.docNumber) {
        const prefix = statement.player.docType ? `${statement.player.docType}-` : '';
        metaParts.push(`Cédula: ${prefix}${statement.player.docNumber}`);
      }
      if (statement.player.clubs.length > 0) {
        metaParts.push(`Club: ${statement.player.clubs.join(', ')}`);
      }
      if (metaParts.length > 0) {
        doc
          .fillColor(PDF_COLORS.muted)
          .font('Helvetica')
          .fontSize(8.2)
          .text(metaParts.join('  ·  '), margin + 14, afterHeaderY + 26, {
            width: contentWidth - 150,
            ellipsis: true,
          });
      }

      doc
        .fillColor(PDF_COLORS.subtle)
        .font('Helvetica-Bold')
        .fontSize(6.6)
        .text('CUENTA NRO.', margin + contentWidth - 128, afterHeaderY + 11, {
          width: 116,
          align: 'right',
        });
      doc
        .fillColor(PDF_COLORS.navy)
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(
          `#${statement.account.accountNumber}`,
          margin + contentWidth - 128,
          afterHeaderY + 21,
          { width: 116, align: 'right' },
        );

      // 4 clean KPI summary cards (no creditLimit, no availableCredit, no delinquency status)
      const activeCharges = statement.charges.filter(
        (c) => c.chargeStatus !== 'CANCELLED',
      );
      const cancelledCount = statement.charges.length - activeCharges.length;
      const finalMeta = describeBalance(statement.period.closingBalance);

      const afterKpisY = drawKpiRow(
        doc,
        afterHeaderY + cardHeight + 12,
        [
          {
            label: 'Saldo Anterior',
            value: formatUsdAbs(statement.period.openingBalance),
            subtitle: describeOpeningBalance(statement.period.openingBalance),
            accentColor: PDF_COLORS.subtle,
            valueColor:
              statement.period.openingBalance < 0
                ? PDF_COLORS.red
                : statement.period.openingBalance > 0
                  ? PDF_COLORS.green
                  : PDF_COLORS.ink,
          },
          {
            label: 'Cargos del Período',
            value: formatUsd(statement.period.totalChargesInPeriod),
            subtitle:
              cancelledCount > 0
                ? `${activeCharges.length} activo(s) · ${cancelledCount} anulado(s)`
                : `${activeCharges.length} cargo(s) activo(s)`,
            accentColor: PDF_COLORS.royal,
          },
          {
            label: 'Pagos del Período',
            value: formatUsd(statement.period.totalPaymentsInPeriod),
            subtitle: `${statement.payments.length} pago(s) aplicado(s)`,
            accentColor: PDF_COLORS.green,
            valueColor: PDF_COLORS.green,
          },
          {
            label: 'Saldo Final',
            value: formatUsdAbs(statement.period.closingBalance),
            subtitle: finalMeta.label,
            accentColor: finalMeta.color,
            valueColor: finalMeta.color,
          },
        ],
        margin,
      );

      const state: PdfLayoutState = { y: afterKpisY, margin, contentWidth };

      // Table 1: Detalle de Cargos del Período (56+154+90+58+58+58+58 = 532)
      let netChargeCents = 0;
      let netPaidCents = 0;
      let netRemainingCents = 0;
      const chargeRows: PdfTableRow[] = statement.charges.map((ch) => {
        const isCancelled = ch.chargeStatus === 'CANCELLED';
        if (!isCancelled) {
          netChargeCents += toCents(ch.chargeAmount);
          netPaidCents += toCents(ch.paidAmount);
          netRemainingCents += toCents(ch.balanceRemaining);
        }
        return {
          muted: isCancelled,
          cells: [
            formatUtcDateDisplay(ch.chargeDate),
            ch.description,
            ch.originLabel,
            formatUsd(ch.chargeAmount),
            formatUsd(ch.paidAmount),
            formatUsd(ch.balanceRemaining),
            {
              text: CHARGE_STATUS_LABELS[ch.chargeStatus] ?? ch.chargeStatus,
              color: chargeStatusColor(ch.chargeStatus),
              bold: !isCancelled,
            },
          ],
        };
      });

      drawPdfTable(doc, state, {
        title: 'Detalle de Cargos del Período',
        columns: [
          { header: 'Fecha', width: 56 },
          { header: 'Concepto', width: 154 },
          { header: 'Origen', width: 90 },
          { header: 'Monto', width: 58, align: 'right' },
          { header: 'Abonado', width: 58, align: 'right' },
          { header: 'Pendiente', width: 58, align: 'right' },
          { header: 'Estado', width: 58, align: 'center' },
        ],
        rows: chargeRows,
        emptyMessage: 'No se registran cargos en el período seleccionado.',
        totalRow:
          chargeRows.length > 0
            ? {
                bold: true,
                cells: [
                  '',
                  'TOTALES (cargos activos)',
                  '',
                  formatUsd(fromCents(netChargeCents)),
                  formatUsd(fromCents(netPaidCents)),
                  formatUsd(fromCents(netRemainingCents)),
                  '',
                ],
              }
            : undefined,
      });

      // Table 2: Pagos Aplicados del Período (56+96+84+52+66+178 = 532)
      let totalPaymentsCents = 0;
      const paymentRows: PdfTableRow[] = statement.payments.map((p) => {
        totalPaymentsCents += toCents(p.paymentAmount);
        return {
          cells: [
            formatUtcDateDisplay(p.paymentDate),
            `#${p.paymentKey} · ${p.paymentMethodName ?? 'Pago'}`,
            `${formatOriginalCurrency(p.originalAmount, p.badge)} (${p.badge})`,
            formatRate(p.bolivarExchange, p.badge),
            {
              text: formatUsd(p.paymentAmount),
              color: PDF_COLORS.green,
              bold: true,
            },
            buildPaymentDestination(p),
          ],
        };
      });

      drawPdfTable(doc, state, {
        title: 'Pagos Aplicados del Período',
        columns: [
          { header: 'Fecha', width: 56 },
          { header: 'Ref. / Método', width: 96 },
          { header: 'Recibido', width: 84, align: 'right' },
          { header: 'Tasa', width: 52, align: 'right' },
          { header: 'Abonado USD', width: 66, align: 'right' },
          { header: 'Aplicación / Destino', width: 178 },
        ],
        rows: paymentRows,
        emptyMessage: 'No se registran pagos aplicados en el período seleccionado.',
        totalRow:
          paymentRows.length > 0
            ? {
                bold: true,
                cells: [
                  '',
                  'TOTAL PAGOS',
                  '',
                  '',
                  { text: formatUsd(fromCents(totalPaymentsCents)), color: PDF_COLORS.green },
                  '',
                ],
              }
            : undefined,
      });

      // Table 3: Movimientos Cronológicos (56+68+196+66+66+80 = 532)
      const movementRows: PdfTableRow[] = [];
      if (statement.period.fromDate) {
        movementRows.push({
          highlightBg: PDF_COLORS.totalBg,
          bold: true,
          cells: [
            formatUtcDateDisplay(statement.period.fromDate),
            'Inicial',
            'Saldo inicial del período',
            '—',
            '—',
            formatUsd(statement.period.openingBalance),
          ],
        });
      }

      for (const m of statement.movements) {
        const isCancelled = m.type === 'CHARGE_CANCELLED';
        const concept = isCancelled
          ? `${m.description} (Anulado — no afecta saldo)`
          : m.description;
        movementRows.push({
          muted: isCancelled,
          cells: [
            formatUtcDateDisplay(m.date),
            `${MOVEMENT_TYPE_LABELS[m.type]} ${m.reference.replace(/^(Cargo|Pago)\s+/, '')}`,
            concept,
            m.debitUsd > 0 ? formatUsd(m.debitUsd) : '—',
            m.creditUsd > 0
              ? { text: formatUsd(m.creditUsd), color: PDF_COLORS.green }
              : '—',
            {
              text: formatUsd(m.runningBalance),
              color:
                m.runningBalance < 0
                  ? PDF_COLORS.red
                  : m.runningBalance > 0
                    ? PDF_COLORS.green
                    : PDF_COLORS.ink,
              bold: true,
            },
          ],
        });
      }

      drawPdfTable(doc, state, {
        title: 'Movimientos Cronológicos',
        columns: [
          { header: 'Fecha', width: 56 },
          { header: 'Referencia', width: 68 },
          { header: 'Concepto', width: 196 },
          { header: 'Débito', width: 66, align: 'right' },
          { header: 'Crédito', width: 66, align: 'right' },
          { header: 'Saldo', width: 80, align: 'right' },
        ],
        rows: movementRows,
        emptyMessage: 'No se registran movimientos en el período seleccionado.',
      });

      drawLeagueFooters(doc, margin);
      (doc as unknown as { end: () => void }).end();
    });
  }
}
