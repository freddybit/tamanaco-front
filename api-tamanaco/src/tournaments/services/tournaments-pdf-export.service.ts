import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import type { ExportFileResult } from '../../payments/services/finances-export.service';
import { formatUtcDateDisplay, formatUtcDateIso } from '../../payments/utils/date-range.util';
import {
  drawLeagueFooters,
  drawLeagueHeader,
  drawPdfTable,
  mixHexWithWhite,
  normalizePdfAccent,
  PDF_COLORS,
  type PdfDoc,
  type PdfLayoutState,
  type PdfTableColumn,
  type PdfTableRow,
  pickReadableInkOnLight,
  pickReadableTextColor,
  sanitizeDownloadFilename,
} from '../../payments/utils/pdf-layout.util';
import { TournamentRepository } from '../repositories/tournament.repository';
import { StagesService } from './stages.service';
import { StandingsService } from './standings.service';
import type { GlobalStandingsQueryDto } from '../dto/global-standings-query.dto';
import type { TiebreakerCriterion } from '../interfaces/tournament.interfaces';
import {
  BRACKET_PDF_PAGE,
  computeBracketPdfPages,
  type PdfBracketMatch,
  type PdfBracketNodeBox,
  type PdfBracketPagePlan,
} from '../utils/bracket-pdf-layout.util';

interface TournamentPdfPalette {
  primary: string;
  secondary: string;
  tertiary: string;
  primaryInk: string;
  secondaryInk: string;
  tertiaryInk: string;
  qualifiedBg: string;
  winnerBg: string;
  pendingBorder: string;
  pendingLine: string;
  advancedLine: string;
  rulesBg: string;
}

const TIEBREAKER_LABELS: Record<TiebreakerCriterion, string> = {
  POINTS: 'Puntos',
  WINS: 'Victorias',
  HEAD_TO_HEAD: 'H2H',
  SETS_DIFF: 'Dif. Sets',
  GAMES_DIFF: 'Dif. Games',
  SETS_WON: 'Sets Ganados',
  GAMES_WON: 'Games Ganados',
  RANKING: 'Ranking',
  MANUAL: 'Desempate Manual',
};

const MODALITY_LABELS: Record<string, string> = {
  SINGLES: 'Singles',
  DOUBLES: 'Dobles',
};

const GROUP_EXPORT_FORMATS = new Set(['ROUND_ROBIN', 'SWISS']);
const BRACKET_EXPORT_FORMATS = new Set([
  'SINGLE_ELIMINATION',
  'DOUBLE_ELIMINATION',
  'CUSTOM',
]);

function resolvePalette(tournament: {
  primaryColor?: string | null;
  secondaryColor?: string | null;
  tertiaryColor?: string | null;
}): TournamentPdfPalette {
  const primary = normalizePdfAccent(tournament.primaryColor, PDF_COLORS.navy);
  const secondary = normalizePdfAccent(tournament.secondaryColor, PDF_COLORS.royal);
  const tertiary = normalizePdfAccent(tournament.tertiaryColor, PDF_COLORS.tennis);
  const tertiaryOnLight = pickReadableInkOnLight(tertiary);

  return {
    primary,
    secondary,
    tertiary,
    primaryInk: pickReadableInkOnLight(primary),
    secondaryInk: pickReadableInkOnLight(secondary),
    tertiaryInk: tertiaryOnLight,
    qualifiedBg: mixHexWithWhite(tertiary, 0.86),
    winnerBg: mixHexWithWhite(tertiary, 0.82),
    pendingBorder: mixHexWithWhite(secondary, 0.45),
    pendingLine: mixHexWithWhite(secondary, 0.35),
    advancedLine: tertiaryOnLight === PDF_COLORS.ink ? primary : tertiary,
    rulesBg: mixHexWithWhite(secondary, 0.93),
  };
}

function formatSetSummary(
  sets: Array<{
    gamesPlayerOne: number;
    gamesPlayerTwo: number;
    tieBreak?: boolean;
    tiePlayerOne?: number | null;
    tiePlayerTwo?: number | null;
    superTieBreak?: boolean;
  }>,
): string {
  if (!sets || sets.length === 0) return '';
  return sets
    .map((s) => {
      const base = `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
      if (s.tieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
        return `${base}(${Math.min(s.tiePlayerOne, s.tiePlayerTwo)})`;
      }
      if (s.superTieBreak) {
        return `[${base}]`;
      }
      return base;
    })
    .join(' ');
}

function formatPct(value: number | undefined): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return '0.0%';
  return `${numeric.toFixed(1)}%`;
}

function formatDiff(val: number): string {
  return `${val >= 0 ? '+' : ''}${val}`;
}

function collectPdfBuffer(doc: PdfDoc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const emitter = doc as unknown as NodeJS.EventEmitter & { end: () => void };
    emitter.on('data', (chunk: Buffer) => chunks.push(chunk));
    emitter.on('end', () => resolve(Buffer.concat(chunks)));
    emitter.on('error', reject);
    emitter.end();
  });
}

@Injectable()
export class TournamentsPdfExportService {
  constructor(
    private readonly tournamentRepository: TournamentRepository,
    private readonly stagesService: StagesService,
    private readonly standingsService: StandingsService,
  ) {}

  async exportStageStandingsPdf(
    tourKey: number,
    stageKey: number,
  ): Promise<ExportFileResult> {
    const tournament = await this.tournamentRepository.findById(tourKey);
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const graph = await this.stagesService.getTournamentGraph(tourKey);
    const stage = graph.stages.find(
      (s) => s.tournamentStageKey === stageKey && s.parentStageKey == null,
    );
    if (!stage) {
      throw new NotFoundException(`Fase #${stageKey} no encontrada en el torneo #${tourKey}`);
    }
    if (!GROUP_EXPORT_FORMATS.has(stage.format)) {
      throw new BadRequestException(
        `La fase "${stage.stageName}" (${stage.format}) no admite exportación de tablas de posiciones. Solo aplica a ROUND_ROBIN o SWISS.`,
      );
    }

    const [standings, globalStandings] = await Promise.all([
      this.standingsService.getStageStandings(tourKey, stageKey),
      this.standingsService.getGlobalStandings(tourKey, {
        stageKey,
        normalizeByPlayed: false,
      }),
    ]);

    const palette = resolvePalette(tournament);
    const margin = 28;
    const doc = new PDFDocument({
      size: 'LETTER',
      layout: 'landscape',
      margin,
      bufferPages: true,
    }) as unknown as PdfDoc;

    const issuedAt = formatUtcDateDisplay(new Date());
    const modalityLabel = MODALITY_LABELS[tournament.modality] ?? tournament.modality;
    const catLabel = tournament.tennisCategory?.categoryName ?? 'Categoría';
    const contentWidth = doc.page.width - margin * 2; // 736 pt

    const startY = drawLeagueHeader(doc, {
      title: tournament.tourName,
      periodText: `${stage.stageName} · ${modalityLabel} · ${catLabel}`,
      issuedAt,
      margin,
      accentColor: palette.primary,
      secondaryAccentColor: palette.secondary,
      tertiaryAccentColor: palette.tertiary,
      showTopBand: true,
    });

    const state: PdfLayoutState = { y: startY, margin, contentWidth };

    // Tiebreaker & scoring summary bar
    const tbText = (standings.appliedTiebreakers ?? [])
      .map((tb, idx) => `${idx + 1}. ${TIEBREAKER_LABELS[tb] ?? tb}`)
      .join('  ·  ');
    const cfg = stage.stageConfig ?? {};
    const ptsText = `Puntuación: V ${cfg.pointsWin ?? 3} · D ${cfg.pointsLoss ?? 1} · WO+ ${cfg.pointsWalkoverWin ?? 3} · WO- ${cfg.pointsWalkoverLoss ?? 0}`;

    doc
      .roundedRect(margin, state.y, contentWidth, 34, 4)
      .fillAndStroke(palette.rulesBg, mixHexWithWhite(palette.secondary, 0.65));
    doc.rect(margin, state.y, 3.5, 34).fill(palette.secondary);
    doc
      .fillColor(palette.secondaryInk)
      .font('Helvetica-Bold')
      .fontSize(7.3)
      .text(ptsText, margin + 11, state.y + 7, { width: contentWidth - 22 });
    doc
      .fillColor(PDF_COLORS.ink)
      .font('Helvetica')
      .fontSize(7.1)
      .text(`Desempates: ${tbText || 'Por defecto'}`, margin + 11, state.y + 19, {
        width: contentWidth - 22,
        lineBreak: false,
        ellipsis: true,
      });
    state.y += 46;

    // Columns sum = 736 pt (LETTER Landscape 792 - 2*28 = 736)
    const columns: PdfTableColumn[] = [
      { header: '#', width: 22, align: 'center' },
      { header: 'Participante', width: 174, align: 'left' },
      { header: 'PJ', width: 28, align: 'center' },
      { header: 'PG', width: 28, align: 'center' },
      { header: 'PP', width: 28, align: 'center' },
      { header: '%P', width: 42, align: 'center' },
      { header: 'SJ', width: 28, align: 'center' },
      { header: 'SG', width: 28, align: 'center' },
      { header: 'SP', width: 28, align: 'center' },
      { header: '%S', width: 42, align: 'center' },
      { header: 'GJ', width: 30, align: 'center' },
      { header: 'GG', width: 30, align: 'center' },
      { header: 'GP', width: 30, align: 'center' },
      { header: '%G', width: 44, align: 'center' },
      { header: 'Pts', width: 34, align: 'center' },
      { header: 'Estado', width: 120, align: 'center' },
    ];

    for (const group of standings.groups ?? []) {
      const rows: PdfTableRow[] = group.rows.map((r) => {
        const statusLabel =
          r.qualifiedVia === 'BEST_RUNNER_UP'
            ? 'Mejor 2°/3°'
            : r.qualified
              ? 'Clasificado'
              : r.isTied
                ? 'Empate'
                : '—';
        return {
          highlightBg: r.qualified ? palette.qualifiedBg : r.isTied ? '#FFFBEB' : undefined,
          rowAccentBarColor: r.qualified ? palette.tertiary : undefined,
          cells: [
            { text: String(r.position), bold: true, align: 'center' },
            { text: r.label, bold: r.qualified },
            { text: String(r.played), align: 'center' },
            { text: String(r.won), align: 'center' },
            { text: String(r.lost), align: 'center' },
            { text: formatPct(r.winPct), bold: r.qualified, color: palette.secondaryInk, align: 'center' },
            { text: String(r.setsPlayed ?? r.setsWon + r.setsLost), align: 'center' },
            { text: String(r.setsWon), align: 'center' },
            { text: String(r.setsLost), align: 'center' },
            { text: formatPct(r.setsWinPct), align: 'center' },
            { text: String(r.gamesPlayed ?? r.gamesWon + r.gamesLost), align: 'center' },
            { text: String(r.gamesWon), align: 'center' },
            { text: String(r.gamesLost), align: 'center' },
            { text: formatPct(r.gamesWinPct), align: 'center' },
            { text: String(r.points), bold: true, color: palette.primaryInk, align: 'center' },
            {
              text: statusLabel,
              bold: r.qualified,
              color: r.qualified
                ? PDF_COLORS.green
                : r.isTied
                  ? PDF_COLORS.amber
                  : PDF_COLORS.subtle,
              align: 'center',
            },
          ],
        };
      });

      drawPdfTable(doc, state, {
        title: group.groupName,
        columns,
        rows,
        emptyMessage: 'Sin participantes asignados en este grupo.',
        headerBgColor: palette.primary,
        sectionAccentColor: palette.primary,
        sectionBarColor: palette.secondary,
        headerHeight: 23,
        padX: 3,
        padY: 5,
        minRowHeight: 22,
        fontSize: 6.9,
      });
    }

    if ((standings.bestRunnersUp ?? []).length > 0) {
      const runnerRows: PdfTableRow[] = standings.bestRunnersUp.map((r, idx) => ({
        highlightBg: mixHexWithWhite(palette.secondary, 0.89),
        rowAccentBarColor: palette.secondary,
        cells: [
          { text: String(idx + 1), bold: true, align: 'center' },
          { text: `${r.label} (${r.groupName})`, bold: true },
          { text: String(r.played), align: 'center' },
          { text: String(r.won), align: 'center' },
          { text: String(r.lost), align: 'center' },
          { text: formatPct(r.winPct), bold: true, color: palette.secondaryInk, align: 'center' },
          { text: String(r.setsPlayed ?? r.setsWon + r.setsLost), align: 'center' },
          { text: String(r.setsWon), align: 'center' },
          { text: String(r.setsLost), align: 'center' },
          { text: formatPct(r.setsWinPct), align: 'center' },
          { text: String(r.gamesPlayed ?? r.gamesWon + r.gamesLost), align: 'center' },
          { text: String(r.gamesWon), align: 'center' },
          { text: String(r.gamesLost), align: 'center' },
          { text: formatPct(r.gamesWinPct), align: 'center' },
          { text: String(r.points), bold: true, color: palette.primaryInk, align: 'center' },
          { text: 'Clasificado', bold: true, color: palette.secondaryInk, align: 'center' },
        ],
      }));

      drawPdfTable(doc, state, {
        title: 'Mejores Segundos / Terceros',
        columns,
        rows: runnerRows,
        emptyMessage: 'No aplica.',
        headerBgColor: palette.secondary,
        sectionAccentColor: palette.secondary,
        sectionBarColor: palette.tertiary,
        headerHeight: 23,
        padX: 3,
        padY: 5,
        minRowHeight: 22,
        fontSize: 6.9,
      });
    }

    // Consolidated Global Standings section (columns sum = 736 pt)
    const globalRows = globalStandings?.rows ?? [];
    if (globalRows.length > 0) {
      const globalCols: PdfTableColumn[] = [
        { header: '#', width: 22, align: 'center' },
        { header: 'Participante', width: 148, align: 'left' },
        { header: 'Grupo', width: 54, align: 'center' },
        { header: 'Pos.', width: 28, align: 'center' },
        { header: 'PJ', width: 26, align: 'center' },
        { header: 'PG', width: 26, align: 'center' },
        { header: 'PP', width: 26, align: 'center' },
        { header: '%P', width: 40, align: 'center' },
        { header: 'SJ', width: 26, align: 'center' },
        { header: 'SG', width: 26, align: 'center' },
        { header: 'SP', width: 26, align: 'center' },
        { header: '%S', width: 40, align: 'center' },
        { header: 'GJ', width: 28, align: 'center' },
        { header: 'GG', width: 28, align: 'center' },
        { header: 'GP', width: 28, align: 'center' },
        { header: '%G', width: 42, align: 'center' },
        { header: 'Pts', width: 32, align: 'center' },
        { header: 'Estado', width: 90, align: 'center' },
      ];

      const gTableRows: PdfTableRow[] = globalRows.map((r) => {
        const statusLabel =
          r.qualifiedVia === 'BEST_RUNNER_UP'
            ? 'Mejor 2°/3°'
            : r.qualified
              ? 'Clasificado'
              : r.isTied
                ? 'Empate'
                : '—';
        return {
          highlightBg: r.qualified ? palette.qualifiedBg : r.isTied ? '#FFFBEB' : undefined,
          rowAccentBarColor: r.qualified ? palette.tertiary : undefined,
          cells: [
            { text: String(r.position), bold: true, align: 'center' },
            { text: r.label, bold: r.qualified },
            { text: r.groupName, align: 'center' },
            { text: `#${r.groupPosition}`, align: 'center' },
            { text: String(r.played), align: 'center' },
            { text: String(r.won), align: 'center' },
            { text: String(r.lost), align: 'center' },
            { text: formatPct(r.winPct), bold: r.qualified, color: palette.secondaryInk, align: 'center' },
            { text: String(r.setsPlayed ?? r.setsWon + r.setsLost), align: 'center' },
            { text: String(r.setsWon), align: 'center' },
            { text: String(r.setsLost), align: 'center' },
            { text: formatPct(r.setsWinPct), align: 'center' },
            { text: String(r.gamesPlayed ?? r.gamesWon + r.gamesLost), align: 'center' },
            { text: String(r.gamesWon), align: 'center' },
            { text: String(r.gamesLost), align: 'center' },
            { text: formatPct(r.gamesWinPct), align: 'center' },
            { text: String(r.points), bold: true, color: palette.primaryInk, align: 'center' },
            {
              text: statusLabel,
              bold: r.qualified,
              color: r.qualified
                ? PDF_COLORS.green
                : r.isTied
                  ? PDF_COLORS.amber
                  : PDF_COLORS.subtle,
              align: 'center',
            },
          ],
        };
      });

      drawPdfTable(doc, state, {
        title: 'Tabla General Consolidada',
        columns: globalCols,
        rows: gTableRows,
        emptyMessage: 'Sin participantes consolidados.',
        headerBgColor: palette.secondary,
        sectionAccentColor: palette.secondary,
        sectionBarColor: palette.tertiary,
        headerHeight: 23,
        padX: 3,
        padY: 5,
        minRowHeight: 22,
        fontSize: 6.8,
      });
    }

    drawLeagueFooters(doc, margin);
    const buffer = await collectPdfBuffer(doc);
    const dateStamp = formatUtcDateIso(new Date());

    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(
        `tablas-${tournament.tourName}-${stage.stageName}-${dateStamp}`,
        'pdf',
      ),
    };
  }

  async exportGlobalStandingsPdf(
    tourKey: number,
    options?: Pick<GlobalStandingsQueryDto, 'stageKey' | 'normalizeByPlayed'>,
  ): Promise<ExportFileResult> {
    const tournament = await this.tournamentRepository.findById(tourKey);
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const globalData = await this.standingsService.getGlobalStandings(tourKey, {
      stageKey: options?.stageKey,
      normalizeByPlayed: options?.normalizeByPlayed,
    });

    const palette = resolvePalette(tournament);
    const margin = 32;
    const doc = new PDFDocument({
      size: 'LETTER',
      layout: 'landscape',
      margin,
      bufferPages: true,
    }) as unknown as PdfDoc;

    const issuedAt = formatUtcDateDisplay(new Date());
    const modalityLabel = MODALITY_LABELS[tournament.modality] ?? tournament.modality;
    const catLabel = tournament.tennisCategory?.categoryName ?? 'Categoría';
    const scopeLabel =
      globalData.scope === 'SINGLE_STAGE' && globalData.referenceStageName
        ? `Alcance: ${globalData.referenceStageName}`
        : 'Alcance: Todas las fases de grupos / suizo';
    const contentWidth = doc.page.width - margin * 2; // 728 pt

    const startY = drawLeagueHeader(doc, {
      title: tournament.tourName,
      periodText: `Tabla General · ${modalityLabel} · ${catLabel} · ${scopeLabel}${globalData.normalizeByPlayed ? ' · Normalizada por PJ' : ''}`,
      issuedAt,
      margin,
      accentColor: palette.primary,
      secondaryAccentColor: palette.secondary,
      tertiaryAccentColor: palette.tertiary,
      showTopBand: true,
    });

    const state: PdfLayoutState = { y: startY, margin, contentWidth };

    const tbText = (globalData.appliedTiebreakers ?? [])
      .map((tb, idx) => `${idx + 1}. ${TIEBREAKER_LABELS[tb] ?? tb}`)
      .join('  ·  ');
    const hasH2H = (globalData.appliedTiebreakers ?? []).includes('HEAD_TO_HEAD');
    const pts = globalData.appliedPoints;
    const infoLine1 = `Puntuación: V ${pts.pointsWin} · D ${pts.pointsLoss} · WO+ ${pts.pointsWalkoverWin} · WO- ${pts.pointsWalkoverLoss}`;
    const infoLine2 = `Desempates: ${tbText || 'Por defecto'}${hasH2H ? '  (H2H omitido entre grupos distintos)' : ''}`;

    doc
      .roundedRect(margin, state.y, contentWidth, 34, 4)
      .fillAndStroke(palette.rulesBg, mixHexWithWhite(palette.secondary, 0.65));
    doc.rect(margin, state.y, 3.5, 34).fill(palette.secondary);
    doc
      .fillColor(palette.secondaryInk)
      .font('Helvetica-Bold')
      .fontSize(7.3)
      .text(infoLine1, margin + 11, state.y + 7, { width: contentWidth - 22 });
    doc
      .fillColor(PDF_COLORS.ink)
      .font('Helvetica')
      .fontSize(7.1)
      .text(infoLine2, margin + 11, state.y + 19, {
        width: contentWidth - 22,
        lineBreak: false,
        ellipsis: true,
      });
    state.y += 46;

    const showNorm = Boolean(globalData.normalizeByPlayed);
    // Content width = 728 pt
    const columns: PdfTableColumn[] = showNorm
      ? [
          { header: '#', width: 22, align: 'center' },
          { header: 'Participante', width: 138, align: 'left' },
          { header: 'Grupo', width: 52, align: 'center' },
          { header: 'Pos.', width: 28, align: 'center' },
          { header: 'PJ', width: 24, align: 'center' },
          { header: 'PG', width: 24, align: 'center' },
          { header: 'PP', width: 24, align: 'center' },
          { header: '%P', width: 38, align: 'center' },
          { header: 'SJ', width: 24, align: 'center' },
          { header: 'SG', width: 24, align: 'center' },
          { header: 'SP', width: 24, align: 'center' },
          { header: '%S', width: 38, align: 'center' },
          { header: 'GJ', width: 26, align: 'center' },
          { header: 'GG', width: 26, align: 'center' },
          { header: 'GP', width: 26, align: 'center' },
          { header: '%G', width: 38, align: 'center' },
          { header: 'Pts', width: 30, align: 'center' },
          { header: 'Pts/PJ', width: 36, align: 'center' },
          { header: 'Estado', width: 86, align: 'center' },
        ]
      : [
          { header: '#', width: 22, align: 'center' },
          { header: 'Participante', width: 158, align: 'left' },
          { header: 'Grupo', width: 56, align: 'center' },
          { header: 'Pos.', width: 28, align: 'center' },
          { header: 'PJ', width: 26, align: 'center' },
          { header: 'PG', width: 26, align: 'center' },
          { header: 'PP', width: 26, align: 'center' },
          { header: '%P', width: 40, align: 'center' },
          { header: 'SJ', width: 26, align: 'center' },
          { header: 'SG', width: 26, align: 'center' },
          { header: 'SP', width: 26, align: 'center' },
          { header: '%S', width: 40, align: 'center' },
          { header: 'GJ', width: 28, align: 'center' },
          { header: 'GG', width: 28, align: 'center' },
          { header: 'GP', width: 28, align: 'center' },
          { header: '%G', width: 40, align: 'center' },
          { header: 'Pts', width: 32, align: 'center' },
          { header: 'Estado', width: 72, align: 'center' },
        ];

    const rows: PdfTableRow[] = (globalData.rows ?? []).map((r) => {
      const statusLabel =
        r.qualifiedVia === 'BEST_RUNNER_UP'
          ? 'M2°'
          : r.qualified
            ? 'Clasif.'
            : r.isTied
              ? 'Empate'
              : '—';
      const baseCells = [
        { text: String(r.position), bold: true, align: 'center' as const },
        { text: r.label, bold: r.qualified },
        { text: r.groupName, align: 'center' as const },
        { text: `#${r.groupPosition}`, align: 'center' as const },
        { text: String(r.played), align: 'center' as const },
        { text: String(r.won), align: 'center' as const },
        { text: String(r.lost), align: 'center' as const },
        { text: formatPct(r.winPct), bold: r.qualified, color: palette.secondaryInk, align: 'center' as const },
        { text: String(r.setsPlayed ?? r.setsWon + r.setsLost), align: 'center' as const },
        { text: String(r.setsWon), align: 'center' as const },
        { text: String(r.setsLost), align: 'center' as const },
        { text: formatPct(r.setsWinPct), align: 'center' as const },
        { text: String(r.gamesPlayed ?? r.gamesWon + r.gamesLost), align: 'center' as const },
        { text: String(r.gamesWon), align: 'center' as const },
        { text: String(r.gamesLost), align: 'center' as const },
        { text: formatPct(r.gamesWinPct), align: 'center' as const },
        { text: String(r.points), bold: true, color: palette.primaryInk, align: 'center' as const },
      ];
      if (showNorm) {
        baseCells.push({
          text: Number(r.pointsPerMatch ?? 0).toFixed(2),
          bold: true,
          color: palette.secondaryInk,
          align: 'center' as const,
        });
      }
      baseCells.push({
        text: statusLabel,
        bold: r.qualified,
        color: r.qualified
          ? PDF_COLORS.green
          : r.isTied
            ? PDF_COLORS.amber
            : PDF_COLORS.subtle,
        align: 'center' as const,
      });

      return {
        highlightBg: r.qualified ? palette.qualifiedBg : r.isTied ? '#FFFBEB' : undefined,
        rowAccentBarColor: r.qualified ? palette.tertiary : undefined,
        cells: baseCells,
      };
    });

    drawPdfTable(doc, state, {
      title: 'Clasificación Global',
      columns,
      rows,
      emptyMessage: 'Aún no hay fases de grupos o sistema suizo con participantes.',
      headerBgColor: palette.primary,
      sectionAccentColor: palette.primary,
      sectionBarColor: palette.secondary,
      headerHeight: 23,
      padX: 3,
      padY: 5,
      minRowHeight: 22,
      fontSize: 6.7,
    });

    drawLeagueFooters(doc, margin);
    const buffer = await collectPdfBuffer(doc);
    const dateStamp = formatUtcDateIso(new Date());

    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(
        `tabla-general-${tournament.tourName}-${dateStamp}`,
        'pdf',
      ),
    };
  }

  async exportBracketPdf(tourKey: number, stageKey: number): Promise<ExportFileResult> {
    const tournament = await this.tournamentRepository.findById(tourKey);
    if (!tournament) {
      throw new NotFoundException(`Torneo #${tourKey} no encontrado`);
    }

    const graph = await this.stagesService.getTournamentGraph(tourKey);
    const stage = graph.stages.find((s) => s.tournamentStageKey === stageKey);
    if (!stage) {
      throw new NotFoundException(`Fase #${stageKey} no encontrada en el torneo #${tourKey}`);
    }
    if (!BRACKET_EXPORT_FORMATS.has(stage.format)) {
      throw new BadRequestException(
        `La fase "${stage.stageName}" (${stage.format}) no es una llave de eliminación. Usa la exportación de tablas de posiciones.`,
      );
    }
    if (!stage.matches || stage.matches.length === 0) {
      throw new BadRequestException(
        `La fase "${stage.stageName}" todavía no tiene partidos generados para exportar.`,
      );
    }

    const palette = resolvePalette(tournament);
    const pages = computeBracketPdfPages(
      stage.matches as unknown as PdfBracketMatch[],
      stage.stageName,
      stage.format,
    );

    const doc = new PDFDocument({
      size: 'LETTER',
      layout: 'landscape',
      margin: BRACKET_PDF_PAGE.margin,
      bufferPages: true,
    }) as unknown as PdfDoc;

    const issuedAt = formatUtcDateDisplay(new Date());
    const modalityLabel = MODALITY_LABELS[tournament.modality] ?? tournament.modality;
    const catLabel = tournament.tennisCategory?.categoryName ?? 'Categoría';

    pages.forEach((plan, pageIdx) => {
      if (pageIdx > 0) doc.addPage();
      this.drawBracketPage(doc, plan, {
        title: tournament.tourName,
        subtitle: `${plan.pageTitle} · ${plan.subtitle} · ${modalityLabel} · ${catLabel}`,
        issuedAt,
        palette,
      });
    });

    drawLeagueFooters(doc, BRACKET_PDF_PAGE.margin);
    const buffer = await collectPdfBuffer(doc);
    const dateStamp = formatUtcDateIso(new Date());

    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(
        `llave-${tournament.tourName}-${stage.stageName}-${dateStamp}`,
        'pdf',
      ),
    };
  }

  private drawBracketPage(
    doc: PdfDoc,
    plan: PdfBracketPagePlan,
    meta: {
      title: string;
      subtitle: string;
      issuedAt: string;
      palette: TournamentPdfPalette;
    },
  ): void {
    const margin = BRACKET_PDF_PAGE.margin;
    const { palette } = meta;

    drawLeagueHeader(doc, {
      title: meta.title,
      periodText: meta.subtitle,
      issuedAt: meta.issuedAt,
      margin,
      accentColor: palette.primary,
      secondaryAccentColor: palette.secondary,
      tertiaryAccentColor: palette.tertiary,
      showTopBand: true,
    });

    // Round headers: secondary color for early rounds, primary + tertiary accent for Final
    const lastRoundIdx = plan.rounds.length - 1;
    plan.rounds.forEach((round, idx) => {
      const isFinalCol = idx === lastRoundIdx && round.label.toUpperCase() === 'FINAL';
      const fill = isFinalCol ? palette.primary : palette.secondary;
      const bar = isFinalCol ? palette.tertiary : palette.primary;
      const textCol = pickReadableTextColor(fill);

      doc
        .roundedRect(
          round.x,
          BRACKET_PDF_PAGE.topY,
          round.width,
          BRACKET_PDF_PAGE.roundHeaderHeight,
          3,
        )
        .fill(fill);
      doc
        .rect(
          round.x,
          BRACKET_PDF_PAGE.topY + BRACKET_PDF_PAGE.roundHeaderHeight - 2.4,
          round.width,
          2.4,
        )
        .fill(bar);
      doc
        .fillColor(textCol)
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(round.label.toUpperCase(), round.x + 6, BRACKET_PDF_PAGE.topY + 6, {
          width: round.width - 12,
          align: 'center',
          lineBreak: false,
          ellipsis: true,
        });
    });

    // Orthogonal connectors — distinct weight & color for active winner paths vs pending
    for (const conn of plan.connectors) {
      if (conn.points.length < 2) continue;
      doc.moveTo(conn.points[0].x, conn.points[0].y);
      for (let i = 1; i < conn.points.length; i++) {
        doc.lineTo(conn.points[i].x, conn.points[i].y);
      }
      doc
        .lineWidth(conn.isAdvanced ? 2.1 : 1.2)
        .strokeColor(conn.isAdvanced ? palette.advancedLine : palette.pendingLine)
        .stroke();

      const endPt = conn.points[conn.points.length - 1];
      doc
        .circle(endPt.x, endPt.y, conn.isAdvanced ? 2.2 : 1.5)
        .fill(conn.isAdvanced ? palette.advancedLine : palette.pendingLine);
    }

    // Match boxes
    for (const box of plan.nodes) {
      this.drawMatchBox(doc, box, palette);
    }

    if (plan.continuationNote) {
      doc
        .fillColor(PDF_COLORS.muted)
        .font('Helvetica-Oblique')
        .fontSize(7.0)
        .text(plan.continuationNote, margin, BRACKET_PDF_PAGE.bottomLimitY + 3, {
          width: BRACKET_PDF_PAGE.contentWidth,
          align: 'right',
          lineBreak: false,
        });
    }
  }

  private drawMatchBox(
    doc: PdfDoc,
    box: PdfBracketNodeBox,
    palette: TournamentPdfPalette,
  ): void {
    const { match, x, y, width, height, isFinal } = box;
    const isCompleted =
      match.status === 'COMPLETED' ||
      match.status === 'WALKOVER' ||
      match.status === 'RETIRED';
    const isLive = match.status === 'IN_PROGRESS';
    const borderColor = match.isBye
      ? PDF_COLORS.border
      : isFinal
        ? palette.tertiary
        : isCompleted
          ? palette.primary
          : palette.pendingBorder;
    const fillColor = match.isBye ? PDF_COLORS.zebra : PDF_COLORS.white;

    doc
      .roundedRect(x, y, width, height, 4)
      .fillAndStroke(fillColor, borderColor);

    // Top accent bar inside card
    const topBarColor = match.isBye
      ? PDF_COLORS.border
      : isFinal || isLive
        ? palette.tertiary
        : palette.primary;
    doc.rect(x + 1, y + 0.5, width - 2, 2.5).fill(topBarColor);

    const innerTop = y + 3;
    const metaH = 14;
    const slotAreaH = height - 3 - metaH;
    const slotH = slotAreaH / 2;
    const fontSize = height <= 44 ? 6.4 : 7.0;

    const slots = [
      match.slots.find((s) => s.slotNumber === 1) ?? {
        slotNumber: 1 as const,
        participationKey: null,
        label: 'Por definir',
        seedNumber: null,
        entryType: null,
      },
      match.slots.find((s) => s.slotNumber === 2) ?? {
        slotNumber: 2 as const,
        participationKey: null,
        label: match.isBye ? 'BYE' : 'Por definir',
        seedNumber: null,
        entryType: null,
      },
    ];

    // Divider line between slots
    doc
      .moveTo(x + 3, innerTop + slotH)
      .lineTo(x + width - 3, innerTop + slotH)
      .lineWidth(0.5)
      .strokeColor(PDF_COLORS.borderLight)
      .stroke();

    slots.forEach((slot, idx) => {
      const sy = innerTop + idx * slotH;
      const isWinner =
        slot.participationKey != null &&
        match.winnerParticipationKey === slot.participationKey;

      if (isWinner) {
        doc.rect(x + 1, sy, width - 2, slotH).fill(palette.winnerBg);
        doc.rect(x + 1, sy, 3.2, slotH).fill(palette.tertiary);
      }

      const seedPrefix = slot.seedNumber ? `[${slot.seedNumber}] ` : '';
      const labelText = `${seedPrefix}${slot.label}`;
      const showChampion = isFinal && isWinner && width >= 150;
      const labelWidth = showChampion ? width - 58 : width - 16;

      doc
        .fillColor(
          match.isBye && slot.slotNumber === 2
            ? PDF_COLORS.subtle
            : isWinner
              ? PDF_COLORS.ink
              : PDF_COLORS.muted,
        )
        .font(isWinner ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(fontSize)
        .text(labelText, x + 8, sy + Math.max(2, (slotH - fontSize) / 2 - 1), {
          width: Math.max(40, labelWidth),
          lineBreak: false,
          ellipsis: true,
        });

      if (showChampion) {
        const pillW = 44;
        const pillX = x + width - pillW - 5;
        const pillY = sy + Math.max(1.5, (slotH - 9) / 2);
        doc.roundedRect(pillX, pillY, pillW, 9, 2).fill(palette.tertiary);
        doc
          .fillColor(pickReadableTextColor(palette.tertiary))
          .font('Helvetica-Bold')
          .fontSize(4.9)
          .text('CAMPEÓN', pillX, pillY + 2, {
            width: pillW,
            align: 'center',
            lineBreak: false,
          });
      }
    });

    // Bottom status / score bar with colored pill
    const barY = y + height - metaH;
    doc.rect(x + 0.5, barY, width - 1, metaH - 0.5).fill(PDF_COLORS.zebra);

    let badgeLabel = 'PEND.';
    let badgeBg = mixHexWithWhite(palette.secondary, 0.85);
    let badgeInk = palette.secondaryInk;

    if (match.isBye) {
      badgeLabel = 'BYE';
      badgeBg = '#E2E8F0';
      badgeInk = PDF_COLORS.muted;
    } else if (match.isWalkover || match.status === 'WALKOVER') {
      badgeLabel = 'WO';
      badgeBg = '#FEF3C7';
      badgeInk = '#92400E';
    } else if (match.isRetired || match.status === 'RETIRED') {
      badgeLabel = 'RET';
      badgeBg = '#FEF3C7';
      badgeInk = '#92400E';
    } else if (isLive) {
      badgeLabel = 'EN VIVO';
      badgeBg = mixHexWithWhite(palette.tertiary, 0.78);
      badgeInk = palette.tertiaryInk;
    } else if (isCompleted) {
      badgeLabel = isFinal ? 'FINAL' : 'FIN';
      badgeBg = mixHexWithWhite(palette.primary, 0.86);
      badgeInk = palette.primaryInk;
    }

    const badgeW = badgeLabel.length >= 6 ? 38 : 32;
    doc.roundedRect(x + 6, barY + 2.2, badgeW, 9.6, 2.5).fill(badgeBg);
    doc
      .fillColor(badgeInk)
      .font('Helvetica-Bold')
      .fontSize(5.3)
      .text(badgeLabel, x + 6, barY + 4.4, {
        width: badgeW,
        align: 'center',
        lineBreak: false,
      });

    const scoreText = formatSetSummary(match.sets);
    if (scoreText) {
      doc
        .fillColor(palette.primaryInk)
        .font('Helvetica-Bold')
        .fontSize(6.1)
        .text(scoreText, x + badgeW + 10, barY + 3.6, {
          width: Math.max(20, width - badgeW - 16),
          align: 'right',
          lineBreak: false,
          ellipsis: true,
        });
    }
  }
}
