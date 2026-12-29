import fs from 'fs';
import path from 'path';

export interface PdfDoc {
  page: {
    width: number;
    height: number;
    margins: { top: number; bottom: number; left: number; right: number };
  };
  rect(x: number, y: number, w: number, h: number): PdfDoc;
  roundedRect(x: number, y: number, w: number, h: number, r: number): PdfDoc;
  circle(x: number, y: number, r: number): PdfDoc;
  moveTo(x: number, y: number): PdfDoc;
  lineTo(x: number, y: number): PdfDoc;
  lineWidth(w: number): PdfDoc;
  strokeColor(c: string): PdfDoc;
  stroke(): PdfDoc;
  fill(c?: string): PdfDoc;
  fillAndStroke(fillColor: string, strokeColor: string): PdfDoc;
  fillColor(c: string): PdfDoc;
  font(name: string): PdfDoc;
  fontSize(size: number): PdfDoc;
  text(
    str: string,
    x: number,
    y: number,
    options?: {
      width?: number;
      height?: number;
      align?: 'left' | 'center' | 'right' | 'justify';
      lineBreak?: boolean;
      ellipsis?: boolean;
    },
  ): PdfDoc;
  heightOfString(
    str: string,
    options?: { width?: number; align?: 'left' | 'center' | 'right' | 'justify' },
  ): number;
  image(src: string, x: number, y: number, options?: { fit?: [number, number] }): PdfDoc;
  addPage(): PdfDoc;
  bufferedPageRange(): { start: number; count: number };
  switchToPage(index: number): PdfDoc;
}

export const PDF_FOOTER_TEXT =
  'Tamanaco Asociación Deportiva · Gestión Torneos de Tenis';

export const PDF_COLORS = {
  navy: '#041162',
  royal: '#1D4ED8',
  tennis: '#84CC16',
  ink: '#0F172A',
  muted: '#475569',
  subtle: '#64748B',
  border: '#CBD5E1',
  borderLight: '#E2E8F0',
  zebra: '#F8FAFC',
  totalBg: '#EEF2FF',
  cardBg: '#F8FAFC',
  emptyBg: '#F8FAFC',
  green: '#15803D',
  red: '#B91C1C',
  amber: '#B45309',
  white: '#FFFFFF',
} as const;

export interface PdfKpiCard {
  label: string;
  value: string;
  subtitle?: string;
  accentColor?: string;
  valueColor?: string;
}

export interface PdfTableColumn {
  header: string;
  width: number;
  align?: 'left' | 'right' | 'center';
}

export interface PdfTableCell {
  text: string;
  color?: string;
  bold?: boolean;
  align?: 'left' | 'right' | 'center';
}

export type PdfTableRowValue = string | PdfTableCell;

export interface PdfTableRow {
  cells: PdfTableRowValue[];
  muted?: boolean;
  highlightBg?: string;
  rowAccentBarColor?: string;
  bold?: boolean;
}

export interface PdfLayoutState {
  y: number;
  margin: number;
  contentWidth: number;
}

export interface PdfTableConfig {
  title: string;
  columns: PdfTableColumn[];
  rows: PdfTableRow[];
  emptyMessage: string;
  totalRow?: PdfTableRow;
  headerHeight?: number;
  headerBgColor?: string;
  sectionAccentColor?: string;
  sectionBarColor?: string;
  padX?: number;
  padY?: number;
  minRowHeight?: number;
  fontSize?: number;
}

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function normalizePdfAccent(
  hex?: string | null,
  fallback: string = PDF_COLORS.navy,
): string {
  const cleaned = hex?.trim();
  if (cleaned && HEX_COLOR_RE.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return fallback;
}

export function mixHexWithWhite(hex: string, whiteRatio: number): string {
  const normalized = normalizePdfAccent(hex);
  const ratio = Math.max(0, Math.min(1, whiteRatio));
  const mixChannel = (offset: number) => {
    const c = parseInt(normalized.slice(offset, offset + 2), 16);
    return Math.round(c * (1 - ratio) + 255 * ratio)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  };
  return `#${mixChannel(1)}${mixChannel(3)}${mixChannel(5)}`;
}

function srgbToLinear(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const normalized = normalizePdfAccent(hex);
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

export function pickReadableTextColor(bgHex: string): '#FFFFFF' | '#0F172A' {
  return relativeLuminance(bgHex) > 0.36 ? '#0F172A' : '#FFFFFF';
}

export function pickReadableInkOnLight(hex: string): string {
  const normalized = normalizePdfAccent(hex);
  return relativeLuminance(normalized) > 0.36 ? PDF_COLORS.ink : normalized;
}

export function resolveLeagueLogoPath(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../assets/logos/logo-tamanaco-sin-fuego.png'),
    path.resolve(process.cwd(), 'src/assets/logos/logo-tamanaco-sin-fuego.png'),
    path.resolve(process.cwd(), 'dist/assets/logos/logo-tamanaco-sin-fuego.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function sanitizeDownloadFilename(base: string, ext = 'pdf'): string {
  const safeBase = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return `${safeBase || 'export'}.${ext}`;
}

export function formatUsd(value: number): string {
  const numeric = Number(value ?? 0);
  const sign = numeric < 0 ? '-' : '';
  return `${sign}$${Math.abs(numeric).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUsdAbs(value: number): string {
  return `$${Math.abs(Number(value ?? 0)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatOriginalCurrency(amount: number, badge: string): string {
  const formatted = Number(amount ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const upper = (badge ?? 'USD').toUpperCase();
  if (upper === 'VES') return `Bs. ${formatted}`;
  if (upper === 'EUR') return `€${formatted}`;
  return `$${formatted}`;
}

export function formatRate(rate: number, badge: string): string {
  const upper = (badge ?? 'USD').toUpperCase();
  if (upper === 'USD') return '—';
  const numeric = Number(rate ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return '—';
  return numeric.toFixed(4);
}

export function formatUsdtPlain(value: number): string {
  const numeric = Number(value ?? 0);
  const sign = numeric < 0 ? '-' : '';
  return `${sign}${Math.abs(numeric).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUsdtCard(value: number): string {
  const formatted = Math.abs(Number(value ?? 0)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} USDT`;
}

export function formatOriginalCurrencyNoDollar(amount: number, badge: string): string {
  const formatted = Number(amount ?? 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const upper = (badge ?? 'USD').toUpperCase();
  if (upper === 'VES') return `Bs. ${formatted}`;
  if (upper === 'EUR') return `€${formatted}`;
  return formatted;
}

export function drawLeagueHeader(
  doc: PdfDoc,
  options: {
    title: string;
    periodText: string;
    issuedAt: string;
    margin: number;
    accentColor?: string;
    secondaryAccentColor?: string;
    tertiaryAccentColor?: string;
    showTopBand?: boolean;
  },
): number {
  const {
    title,
    periodText,
    issuedAt,
    margin,
    accentColor,
    secondaryAccentColor,
    tertiaryAccentColor,
    showTopBand = false,
  } = options;
  const primary = accentColor ? normalizePdfAccent(accentColor) : PDF_COLORS.navy;
  const secondary = secondaryAccentColor
    ? normalizePdfAccent(secondaryAccentColor, PDF_COLORS.royal)
    : PDF_COLORS.tennis;
  const tertiary = tertiaryAccentColor
    ? normalizePdfAccent(tertiaryAccentColor, PDF_COLORS.tennis)
    : secondary;
  const titleInk = showTopBand ? pickReadableInkOnLight(primary) : primary;

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - margin * 2;
  const topY = 14;
  const logoSize = 96;
  const logoPath = resolveLeagueLogoPath();
  const leftTextX = showTopBand ? margin + 12 : margin;
  const leftBlockWidth = contentWidth - logoSize - (showTopBand ? 28 : 16);

  // Measure title & subtitle heights to prevent overlap on long names
  doc.font('Helvetica-Bold').fontSize(24);
  const titleHeight = Math.max(26, Math.ceil(doc.heightOfString(title, { width: leftBlockWidth })));
  const titleY = topY + (titleHeight > 32 ? 8 : 16);
  const periodY = titleY + titleHeight + 4;
  doc.font('Helvetica').fontSize(10);
  const periodHeight = Math.max(
    12,
    Math.ceil(doc.heightOfString(periodText, { width: leftBlockWidth })),
  );
  const issuedY = periodY + periodHeight + 3;
  const dividerY = Math.max(topY + logoSize + 4, issuedY + 18);

  if (showTopBand) {
    doc.rect(0, 0, pageWidth, 5).fill(primary);
    doc
      .roundedRect(margin, topY - 2, contentWidth, dividerY - topY, 4)
      .fill(mixHexWithWhite(primary, 0.94));
    doc.rect(margin, topY - 2, 4, dividerY - topY).fill(primary);
  }

  doc
    .fillColor(titleInk)
    .font('Helvetica-Bold')
    .fontSize(24)
    .text(title, leftTextX, titleY, { width: leftBlockWidth, align: 'left' });
  doc
    .fillColor(PDF_COLORS.ink)
    .font('Helvetica')
    .fontSize(10)
    .text(periodText, leftTextX, periodY, { width: leftBlockWidth, align: 'left' });
  doc
    .fillColor(PDF_COLORS.subtle)
    .font('Helvetica')
    .fontSize(8.8)
    .text(`Emitido: ${issuedAt}`, leftTextX, issuedY, {
      width: leftBlockWidth,
      align: 'left',
    });

  if (logoPath) {
    try {
      const logoX = pageWidth - margin - logoSize - (showTopBand ? 6 : 0);
      const logoY = topY + Math.max(0, Math.round((dividerY - topY - logoSize) / 2));
      doc.image(logoPath, logoX, logoY, {
        fit: [logoSize, logoSize],
      });
    } catch {
      // Ignore unreadable logo asset; keep layout intact.
    }
  }

  doc.rect(margin, dividerY, contentWidth, 2.5).fill(primary);
  if (showTopBand) {
    const splitW = Math.round(contentWidth * 0.6);
    doc.rect(margin, dividerY + 3.2, splitW, 1.8).fill(secondary);
    doc.rect(margin + splitW, dividerY + 3.2, contentWidth - splitW, 1.8).fill(tertiary);
  } else {
    doc.rect(margin, dividerY + 3.5, contentWidth, 1.2).fill(secondary);
  }

  return dividerY + 12;
}

export function drawKpiRow(
  doc: PdfDoc,
  y: number,
  cards: PdfKpiCard[],
  margin: number,
): number {
  const contentWidth = doc.page.width - margin * 2;
  const gap = 8;
  const cardWidth = (contentWidth - gap * (cards.length - 1)) / cards.length;
  const cardHeight = 52;

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardWidth + gap);
    const accent = card.accentColor ?? PDF_COLORS.navy;

    doc
      .roundedRect(x, y, cardWidth, cardHeight, 4)
      .fillAndStroke(PDF_COLORS.cardBg, PDF_COLORS.border);
    doc.rect(x, y, cardWidth, 3).fill(accent);

    doc
      .fillColor(PDF_COLORS.muted)
      .font('Helvetica-Bold')
      .fontSize(6.6)
      .text(card.label.toUpperCase(), x + 8, y + 9, {
        width: cardWidth - 16,
        lineBreak: false,
        ellipsis: true,
      });
    doc
      .fillColor(card.valueColor ?? PDF_COLORS.ink)
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(card.value, x + 8, y + 20, {
        width: cardWidth - 16,
        lineBreak: false,
        ellipsis: true,
      });

    if (card.subtitle) {
      doc
        .fillColor(PDF_COLORS.subtle)
        .font('Helvetica')
        .fontSize(6.8)
        .text(card.subtitle, x + 8, y + 37, {
          width: cardWidth - 16,
          lineBreak: false,
          ellipsis: true,
        });
    }
  });

  return y + cardHeight + 16;
}

export function ensurePdfSpace(
  doc: PdfDoc,
  state: PdfLayoutState,
  neededHeight: number,
  onNewPage?: () => void,
): void {
  const bottomLimit = doc.page.height - 46;
  if (state.y + neededHeight > bottomLimit) {
    doc.addPage();
    state.y = 32;
    onNewPage?.();
  }
}

export function drawSectionHeading(
  doc: PdfDoc,
  state: PdfLayoutState,
  title: string,
  options?: { accentColor?: string; barColor?: string },
): void {
  const titleColor = options?.accentColor
    ? normalizePdfAccent(options.accentColor)
    : PDF_COLORS.navy;
  const barColor = options?.barColor
    ? normalizePdfAccent(options.barColor)
    : PDF_COLORS.tennis;
  doc.rect(state.margin, state.y + 1, 3, 12).fill(barColor);
  doc
    .fillColor(titleColor)
    .font('Helvetica-Bold')
    .fontSize(10.2)
    .text(title, state.margin + 8, state.y, { width: state.contentWidth - 8 });
  state.y += 17;
}

function normalizeCell(value: PdfTableRowValue): PdfTableCell {
  if (typeof value === 'string') {
    return { text: value };
  }
  return value;
}

export function drawPdfTable(
  doc: PdfDoc,
  state: PdfLayoutState,
  config: PdfTableConfig,
): void {
  const {
    title,
    columns,
    rows,
    emptyMessage,
    totalRow,
    headerHeight = 20,
    headerBgColor,
    sectionAccentColor,
    sectionBarColor,
    padX = 5,
    padY = 5,
    minRowHeight = 20,
    fontSize = 7.4,
  } = config;
  const resolvedHeaderBg = headerBgColor
    ? normalizePdfAccent(headerBgColor)
    : PDF_COLORS.navy;
  const resolvedHeaderText = headerBgColor
    ? pickReadableTextColor(resolvedHeaderBg)
    : PDF_COLORS.white;
  const headingOptions =
    sectionAccentColor || sectionBarColor || headerBgColor
      ? {
          accentColor: pickReadableInkOnLight(sectionAccentColor ?? resolvedHeaderBg),
          barColor: sectionBarColor ?? resolvedHeaderBg,
        }
      : undefined;

  const drawHeader = () => {
    doc.rect(state.margin, state.y, state.contentWidth, headerHeight).fill(resolvedHeaderBg);
    let cx = state.margin;
    doc.fillColor(resolvedHeaderText).font('Helvetica-Bold').fontSize(7.1);
    for (const col of columns) {
      doc.text(col.header, cx + padX, state.y + (headerHeight - 8) / 2, {
        width: col.width - padX * 2,
        align: col.align ?? 'left',
        lineBreak: false,
        ellipsis: true,
      });
      cx += col.width;
    }
    state.y += headerHeight;
  };

  // Ensure section heading + header + at least 1 row or empty state fit together
  ensurePdfSpace(doc, state, 17 + headerHeight + 28);
  drawSectionHeading(doc, state, title, headingOptions);
  drawHeader();

  if (rows.length === 0) {
    doc
      .rect(state.margin, state.y, state.contentWidth, 26)
      .fillAndStroke(PDF_COLORS.emptyBg, PDF_COLORS.borderLight);
    doc
      .fillColor(PDF_COLORS.muted)
      .font('Helvetica-Oblique')
      .fontSize(7.8)
      .text(emptyMessage, state.margin + 10, state.y + 9, {
        width: state.contentWidth - 20,
      });
    state.y += 40;
    return;
  }

  const measureRowHeight = (row: PdfTableRow, size: number): number => {
    let maxHeight = 10;
    row.cells.forEach((rawCell, idx) => {
      const cell = normalizeCell(rawCell);
      const col = columns[idx];
      doc
        .font(row.bold || cell.bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size);
      const h = doc.heightOfString(cell.text || '', {
        width: Math.max(10, col.width - padX * 2),
        align: cell.align ?? col.align ?? 'left',
      });
      if (h > maxHeight) maxHeight = h;
    });
    return Math.max(minRowHeight, Math.ceil(maxHeight) + padY * 2);
  };

  const paintRow = (row: PdfTableRow, idx: number, isTotal = false) => {
    const size = isTotal ? fontSize + 0.2 : fontSize;
    const rowHeight = measureRowHeight(row, size);
    ensurePdfSpace(doc, state, rowHeight, drawHeader);

    const bg = isTotal
      ? PDF_COLORS.totalBg
      : row.highlightBg ?? (idx % 2 === 1 ? PDF_COLORS.zebra : PDF_COLORS.white);
    doc.rect(state.margin, state.y, state.contentWidth, rowHeight).fill(bg);

    if (!isTotal && row.rowAccentBarColor) {
      doc
        .rect(state.margin, state.y, 3, rowHeight)
        .fill(normalizePdfAccent(row.rowAccentBarColor));
    }

    if (isTotal) {
      doc
        .moveTo(state.margin, state.y)
        .lineTo(state.margin + state.contentWidth, state.y)
        .lineWidth(1.2)
        .strokeColor(PDF_COLORS.navy)
        .stroke();
    } else {
      doc
        .moveTo(state.margin, state.y + rowHeight)
        .lineTo(state.margin + state.contentWidth, state.y + rowHeight)
        .lineWidth(0.5)
        .strokeColor(PDF_COLORS.borderLight)
        .stroke();
    }

    let cx = state.margin;
    row.cells.forEach((rawCell, colIdx) => {
      const cell = normalizeCell(rawCell);
      const col = columns[colIdx];
      const textColor =
        cell.color ??
        (isTotal
          ? PDF_COLORS.navy
          : row.muted
            ? PDF_COLORS.subtle
            : PDF_COLORS.ink);
      doc
        .fillColor(textColor)
        .font(isTotal || row.bold || cell.bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(size)
        .text(cell.text || '', cx + padX, state.y + padY, {
          width: Math.max(10, col.width - padX * 2),
          align: cell.align ?? col.align ?? 'left',
        });
      cx += col.width;
    });

    state.y += rowHeight;
  };

  rows.forEach((row, idx) => paintRow(row, idx, false));
  if (totalRow) {
    paintRow(totalRow, rows.length, true);
  }

  state.y += 16;
}

export function drawLeagueFooters(doc: PdfDoc, margin: number): void {
  const contentWidth = doc.page.width - margin * 2;
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    try {
      const lineY = doc.page.height - 34;
      doc
        .moveTo(margin, lineY)
        .lineTo(margin + contentWidth, lineY)
        .lineWidth(0.6)
        .strokeColor(PDF_COLORS.border)
        .stroke();
      doc
        .fillColor(PDF_COLORS.subtle)
        .font('Helvetica')
        .fontSize(7.5)
        .text(
          `${PDF_FOOTER_TEXT}  ·  Página ${i - range.start + 1} de ${range.count}`,
          margin,
          lineY + 7,
          { width: contentWidth, align: 'center', lineBreak: false },
        );
    } finally {
      doc.page.margins.bottom = prevBottomMargin;
    }
  }
}
