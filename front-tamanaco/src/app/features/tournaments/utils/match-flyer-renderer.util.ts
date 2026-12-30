import type {
  MatchNode,
  ParticipationPlayerInfo,
  TournamentDetail,
  TournamentGraph,
} from '../models/tournament.model';
import {
  DEFAULT_TOURNAMENT_LOGO_URL,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  getContrastTextColor,
  normalizeHexColor,
  resolveTournamentLogoUrl,
} from './tournament-theme.util';

export const FLYER_WIDTH = 1080;
export const FLYER_HEIGHT = 1920;

export interface MatchFlyerTournamentInput {
  tourName: string;
  modality: TournamentDetail['modality'];
  logo?: string | null;
  logoUrl?: string | null;
  sponsorImageUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  tertiaryColor?: string | null;
  tennisCategory?: { categoryName?: string | null } | null;
  categoryName?: string | null;
  participations: Array<{
    partKey: number;
    players: Array<{
      fullName: string;
      photoUrl?: string | null;
    }>;
  }>;
}

export interface MatchFlyerPlayer {
  fullName: string;
  initials: string;
  photoUrl: string | null;
}

export interface MatchFlyerSlot {
  label: string;
  seedNumber: number | null;
  players: MatchFlyerPlayer[];
  isWinner: boolean;
}

export interface MatchFlyerData {
  tournamentName: string;
  tournamentLogoUrl: string;
  sponsorImageUrl: string | null;
  tamanacoLogoUrl: string;
  phaseSubtitle: string;
  primaryColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  slot1: MatchFlyerSlot;
  slot2: MatchFlyerSlot;
  isFinished: boolean;
  isLive: boolean;
  statusBadgeText: string;
  scoreDisplay: string;
  scheduleLine: string;
  courtLine: string;
}

export function getPersonInitials(name: string): string {
  const clean = (name || '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (clean.length === 0) return '??';
  if (clean.length === 1) return clean[0].slice(0, 2).toUpperCase();
  return `${clean[0][0]}${clean[clean.length - 1][0]}`.toUpperCase();
}

function sanitizeSegment(raw: string, fallback: string): string {
  const normalized = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return normalized.slice(0, 48) || fallback;
}

export function buildMatchFlyerFilename(slot1Label: string, slot2Label: string): string {
  const p1 = sanitizeSegment(slot1Label, 'Jugador_1');
  const p2 = sanitizeSegment(slot2Label, 'Jugador_2');
  return `Flyer_Partido_${p1}_vs_${p2}.png`;
}

export function deriveMatchPhaseSubtitle(
  match: MatchNode,
  graph: TournamentGraph,
  tournament: MatchFlyerTournamentInput,
): string {
  const stage = graph.stages.find((s) => s.tournamentStageKey === match.stageKey) ?? null;
  const parent =
    stage?.parentStageKey != null
      ? (graph.stages.find((s) => s.tournamentStageKey === stage.parentStageKey) ?? null)
      : null;

  const effectiveFormat = parent?.format ?? stage?.format ?? 'SINGLE_ELIMINATION';
  let phaseLabel = '';

  if (effectiveFormat === 'ROUND_ROBIN' || effectiveFormat === 'SWISS') {
    const groupName = stage?.stageName?.trim() || 'FASE DE GRUPOS';
    phaseLabel = `${groupName} · RONDA ${match.roundNumber}`;
  } else {
    const stageMatches = stage?.matches ?? [];
    const distinctRounds = Array.from(new Set(stageMatches.map((m) => m.roundNumber))).sort(
      (a, b) => a - b,
    );
    const maxRound = distinctRounds.length > 0 ? distinctRounds[distinctRounds.length - 1] : match.roundNumber;
    const fromEnd = maxRound - match.roundNumber;
    if (fromEnd === 0) phaseLabel = 'FINAL';
    else if (fromEnd === 1) phaseLabel = 'SEMIFINAL';
    else if (fromEnd === 2) phaseLabel = 'CUARTOS DE FINAL';
    else if (fromEnd === 3) phaseLabel = 'OCTAVOS DE FINAL';
    else phaseLabel = `RONDA ${match.roundNumber}`;
  }

  const category = (
    tournament.tennisCategory?.categoryName ??
    tournament.categoryName ??
    ''
  ).trim();
  const modality = tournament.modality === 'DOUBLES' ? 'DOBLES' : 'SINGLES';
  const parts = [phaseLabel, category, modality].filter(Boolean);
  return parts.join(' · ').toUpperCase();
}

export function formatFlyerSets(match: MatchNode): string {
  if (match.isWalkover && (!match.sets || match.sets.length === 0)) {
    return 'W.O.';
  }
  if (!match.sets || match.sets.length === 0) {
    return match.isRetired ? 'RET.' : '';
  }
  const ordered = [...match.sets].sort((a, b) => a.setNumber - b.setNumber);
  const formatted = ordered
    .map((s) => {
      const base = `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
      if (s.tieBreak || s.superTieBreak) {
        const t1 = s.tiePlayerOne;
        const t2 = s.tiePlayerTwo;
        if (t1 != null && t2 != null) {
          return `${base}(${Math.min(t1, t2)})`;
        }
      }
      return base;
    })
    .join('   ');
  return match.isRetired ? `${formatted} (RET)` : formatted;
}

export function formatScheduledDate(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    const datePart = new Intl.DateTimeFormat('es-VE', {
      day: '2-digit',
      month: 'short',
    }).format(dt);
    const timePart = new Intl.DateTimeFormat('es-VE', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    return `${datePart.replace('.', '')} · ${timePart}`;
  } catch {
    return dt.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function resolveSlotPlayers(
  participationKey: number | null,
  fallbackLabel: string,
  tournament: MatchFlyerTournamentInput,
): MatchFlyerPlayer[] {
  if (participationKey != null) {
    const par = tournament.participations.find((p) => p.partKey === participationKey);
    if (par && par.players.length > 0) {
      return par.players.slice(0, 2).map((pl: Pick<ParticipationPlayerInfo, 'fullName' | 'photoUrl'>) => ({
        fullName: pl.fullName,
        initials: getPersonInitials(pl.fullName),
        photoUrl: pl.photoUrl || null,
      }));
    }
  }

  const splitNames = (fallbackLabel || 'Por definir')
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  if (splitNames.length === 0) {
    return [{ fullName: 'Por definir', initials: 'PD', photoUrl: null }];
  }
  return splitNames.slice(0, 2).map((name) => ({
    fullName: name,
    initials: getPersonInitials(name),
    photoUrl: null,
  }));
}

export function buildMatchFlyerData(
  match: MatchNode,
  tournament: MatchFlyerTournamentInput,
  graph: TournamentGraph,
  overrides?: { scheduleText?: string; courtText?: string },
): MatchFlyerData {
  const primary =
    normalizeHexColor(tournament.primaryColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const secondary = normalizeHexColor(tournament.secondaryColor) ?? '#0EA5E9';
  const tertiary = normalizeHexColor(tournament.tertiaryColor) ?? '#FACC15';

  const s1 = match.slots?.[0] ?? {
    slotNumber: 1 as const,
    participationKey: null,
    label: 'Por definir',
    seedNumber: null,
    entryType: null,
  };
  const s2 = match.slots?.[1] ?? {
    slotNumber: 2 as const,
    participationKey: null,
    label: 'Por definir',
    seedNumber: null,
    entryType: null,
  };

  const isFinished =
    match.status === 'COMPLETED' ||
    match.status === 'WALKOVER' ||
    match.status === 'RETIRED';
  const isLive = match.status === 'IN_PROGRESS';

  let statusBadgeText = 'PRÓXIMO PARTIDO';
  if (match.status === 'WALKOVER' || match.isWalkover) statusBadgeText = 'WALKOVER';
  else if (match.status === 'RETIRED' || match.isRetired) statusBadgeText = 'RETIRO';
  else if (match.status === 'COMPLETED') statusBadgeText = 'FINALIZADO';
  else if (isLive) statusBadgeText = 'EN VIVO';

  const defaultSchedule = formatScheduledDate(match.scheduledAt) || 'Fecha por confirmar';
  const scheduleLine = (overrides?.scheduleText?.trim() || defaultSchedule).trim();
  const courtLine = (overrides?.courtText?.trim() || match.pitchName?.trim() || '').trim();

  return {
    tournamentName: (tournament.tourName || 'Torneo Tamanaco').trim(),
    tournamentLogoUrl: resolveTournamentLogoUrl(tournament.logoUrl, tournament.logo),
    sponsorImageUrl: tournament.sponsorImageUrl?.trim() || null,
    tamanacoLogoUrl: DEFAULT_TOURNAMENT_LOGO_URL,
    phaseSubtitle: deriveMatchPhaseSubtitle(match, graph, tournament),
    primaryColor: primary,
    secondaryColor: secondary,
    tertiaryColor: tertiary,
    slot1: {
      label: s1.label || 'Por definir',
      seedNumber: s1.seedNumber ?? null,
      players: resolveSlotPlayers(s1.participationKey, s1.label, tournament),
      isWinner:
        s1.participationKey != null && match.winnerParticipationKey === s1.participationKey,
    },
    slot2: {
      label: s2.label || 'Por definir',
      seedNumber: s2.seedNumber ?? null,
      players: resolveSlotPlayers(s2.participationKey, s2.label, tournament),
      isWinner:
        s2.participationKey != null && match.winnerParticipationKey === s2.participationKey,
    },
    isFinished,
    isLive,
    statusBadgeText,
    scoreDisplay: formatFlyerSets(match),
    scheduleLine,
    courtLine,
  };
}

function loadImgFromSrc(src: string, crossOrigin?: 'anonymous'): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, 4000);
    const finish = (value: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

export async function loadImageSafeForCanvas(
  url: string,
  blobLoader?: (url: string) => Promise<Blob | null>,
): Promise<HTMLImageElement | null> {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) return null;

  // Same-origin or relative paths load safely without CORS fetch overhead.
  if (trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return loadImgFromSrc(trimmed);
  }

  if (blobLoader) {
    try {
      const proxiedBlob = await blobLoader(trimmed);
      if (proxiedBlob) {
        const objUrl = URL.createObjectURL(proxiedBlob);
        try {
          return await loadImgFromSrc(objUrl);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      }
    } catch {
      // Fall through to direct CORS fetch fallback
    }
  }

  try {
    const res = await fetch(trimmed, { mode: 'cors', credentials: 'omit' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      return await loadImgFromSrc(objUrl);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  return {
    r: parseInt(clean.slice(1, 3), 16),
    g: parseInt(clean.slice(3, 5), 16),
    b: parseInt(clean.slice(5, 7), 16),
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawSkewedPlate(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  h: number,
  skewPx: number,
): void {
  const x0 = cx - w / 2;
  ctx.beginPath();
  ctx.moveTo(x0 + skewPx, y);
  ctx.lineTo(x0 + w + skewPx, y);
  ctx.lineTo(x0 + w - skewPx, y + h);
  ctx.lineTo(x0 - skewPx, y + h);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(dw / iw, dh / ih);
  const rw = iw * scale;
  const rh = ih * scale;
  ctx.drawImage(img, dx + (dw - rw) / 2, dy + (dh - rh) / 2, rw, rh);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        current = [current, ...words.slice(i + 1)].join(' ');
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  startSize: number,
  minSize: number,
  fontWeight: string,
  maxLines = 2,
): void {
  let size = startSize;
  const family = "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif";
  let lines: string[] = [];

  while (size >= minSize) {
    ctx.font = `${fontWeight} ${size}px ${family}`;
    lines = wrapLines(ctx, text, maxWidth, maxLines);
    const fits = lines.every((l) => ctx.measureText(l).width <= maxWidth * 1.03);
    if (fits) break;
    size -= 3;
  }

  ctx.font = `${fontWeight} ${Math.max(size, minSize)}px ${family}`;
  const lineH = Math.max(size, minSize) * 1.12;
  const startY = cy - ((lines.length - 1) * lineH) / 2;
  lines.forEach((line, idx) => {
    let display = line;
    while (ctx.measureText(display).width > maxWidth + 6 && display.length > 4) {
      display = `${display.slice(0, -2)}…`;
    }
    ctx.fillText(display, cx, startY + idx * lineH);
  });
}

function drawCircularAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  img: HTMLImageElement | null,
  initials: string,
  primary: string,
  secondary: string,
  tertiary: string,
  isWinner: boolean,
): void {
  ctx.save();
  ctx.shadowColor = isWinner ? rgba(tertiary, 0.72) : rgba(secondary, 0.45);
  ctx.shadowBlur = isWinner ? 44 : 30;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.fillStyle = isWinner ? tertiary : secondary;
  ctx.fill();
  ctx.restore();

  // Dark inner gap ring for crisp double-glow border
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0B132B';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (img) {
    drawImageCover(ctx, img, cx - r, cy - r, r * 2, r * 2);
  } else {
    const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grad.addColorStop(0, primary);
    grad.addColorStop(1, '#0F172A');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    ctx.strokeStyle = rgba(tertiary, 0.25);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + r * 0.45, cy - r * 0.45, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(r * 0.62)}px 'Inter', 'Segoe UI', system-ui, sans-serif`;
    ctx.fillText(initials, cx, cy + 4);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawSlotAvatars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  players: MatchFlyerPlayer[],
  imgMap: Map<string, HTMLImageElement>,
  primary: string,
  secondary: string,
  tertiary: string,
  isWinner: boolean,
): void {
  if (players.length >= 2) {
    const r = 104;
    const offset = 74;
    const p1 = players[0];
    const p2 = players[1];
    drawCircularAvatar(
      ctx,
      cx - offset,
      cy + 8,
      r,
      p1.photoUrl ? (imgMap.get(p1.photoUrl) ?? null) : null,
      p1.initials,
      primary,
      secondary,
      tertiary,
      isWinner,
    );
    drawCircularAvatar(
      ctx,
      cx + offset,
      cy - 8,
      r,
      p2.photoUrl ? (imgMap.get(p2.photoUrl) ?? null) : null,
      p2.initials,
      primary,
      secondary,
      tertiary,
      isWinner,
    );
    return;
  }

  const p = players[0] ?? { fullName: 'Por definir', initials: 'PD', photoUrl: null };
  drawCircularAvatar(
    ctx,
    cx,
    cy,
    144,
    p.photoUrl ? (imgMap.get(p.photoUrl) ?? null) : null,
    p.initials,
    primary,
    secondary,
    tertiary,
    isWinner,
  );
}

function drawCourtTexture(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 3;

  // Outer court silhouette centered in lower/mid canvas
  ctx.strokeRect(110, 320, 860, 1280);
  // Singles sidelines
  ctx.strokeRect(215, 320, 650, 1280);
  // Service lines
  ctx.beginPath();
  ctx.moveTo(215, 650);
  ctx.lineTo(865, 650);
  ctx.moveTo(215, 1270);
  ctx.lineTo(865, 1270);
  // Center service line
  ctx.moveTo(540, 650);
  ctx.lineTo(540, 1270);
  // Center marks
  ctx.moveTo(540, 320);
  ctx.lineTo(540, 354);
  ctx.moveTo(540, 1566);
  ctx.lineTo(540, 1600);
  ctx.stroke();

  // Dashed net line
  ctx.setLineDash([16, 14]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(80, 960);
  ctx.lineTo(1000, 960);
  ctx.stroke();
  ctx.restore();
}

export async function renderMatchFlyerToPngBlob(
  data: MatchFlyerData,
  blobLoader?: (url: string) => Promise<Blob | null>,
): Promise<{ blob: Blob; hadImageFallback: boolean }> {
  if (typeof document === 'undefined') {
    throw new Error('La exportación a PNG solo está disponible en el navegador.');
  }

  const urlsToLoad = new Set<string>([data.tournamentLogoUrl, data.tamanacoLogoUrl]);
  if (data.sponsorImageUrl) urlsToLoad.add(data.sponsorImageUrl);
  const playerPhotoUrls = new Set<string>();
  for (const p of [...data.slot1.players, ...data.slot2.players]) {
    if (p.photoUrl) {
      urlsToLoad.add(p.photoUrl);
      playerPhotoUrls.add(p.photoUrl);
    }
  }

  const imgMap = new Map<string, HTMLImageElement>();
  let hadImageFallback = false;

  await Promise.all(
    [...urlsToLoad].map(async (u) => {
      const img = await loadImageSafeForCanvas(u, blobLoader);
      if (img) {
        imgMap.set(u, img);
      } else if (playerPhotoUrls.has(u)) {
        hadImageFallback = true;
      }
    }),
  );

  const canvas = document.createElement('canvas');
  canvas.width = FLYER_WIDTH;
  canvas.height = FLYER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de exportación.');
  }

  const { primaryColor: p, secondaryColor: s, tertiaryColor: t } = data;

  // 1. Dynamic dark sports background with 135deg gradient & polygonal slashes
  const bg = ctx.createLinearGradient(0, 0, FLYER_WIDTH, FLYER_HEIGHT);
  bg.addColorStop(0, '#0B132B');
  bg.addColorStop(0.45, p);
  bg.addColorStop(1, '#070C1C');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, FLYER_WIDTH, FLYER_HEIGHT);

  ctx.save();
  ctx.fillStyle = rgba(s, 0.16);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(740, 0);
  ctx.lineTo(220, 920);
  ctx.lineTo(0, 760);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rgba(t, 0.14);
  ctx.beginPath();
  ctx.moveTo(FLYER_WIDTH, 1140);
  ctx.lineTo(FLYER_WIDTH, 1520);
  ctx.lineTo(420, FLYER_HEIGHT);
  ctx.lineTo(240, FLYER_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Sharp accent stripe top-right
  ctx.fillStyle = rgba(t, 0.85);
  ctx.beginPath();
  ctx.moveTo(820, 0);
  ctx.lineTo(860, 0);
  ctx.lineTo(540, 310);
  ctx.lineTo(500, 310);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawCourtTexture(ctx);

  // Soft radial light behind matchup
  const glow = ctx.createRadialGradient(540, 860, 60, 540, 860, 540);
  glow.addColorStop(0, rgba(s, 0.34));
  glow.addColorStop(1, 'rgba(11,19,43,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 320, FLYER_WIDTH, 1080);

  // 2. Header: Tournament logo (transparent, prominent), title, and skewed phase ribbon
  const tourLogo = imgMap.get(data.tournamentLogoUrl) ?? imgMap.get(data.tamanacoLogoUrl) ?? null;
  if (tourLogo) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 24;
    drawImageContain(ctx, tourLogo, 340, 44, 400, 236);
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  drawFittedText(ctx, data.tournamentName.toUpperCase(), 540, 336, 920, 62, 34, '900', 2);

  // Skewed phase band
  ctx.save();
  drawSkewedPlate(ctx, 540, 412, 860, 72, 20);
  const bandGrad = ctx.createLinearGradient(110, 412, 970, 484);
  bandGrad.addColorStop(0, t);
  bandGrad.addColorStop(1, s);
  ctx.fillStyle = bandGrad;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = getContrastTextColor(t);
  drawFittedText(ctx, data.phaseSubtitle, 540, 448, 800, 28, 18, '800', 1);

  // 3. Matchup Center (Player 1, VS medallion, Player 2)
  const leftCx = 278;
  const rightCx = 802;
  const avatarCy = 788;

  drawSlotAvatars(ctx, leftCx, avatarCy, data.slot1.players, imgMap, p, s, t, data.slot1.isWinner);
  drawSlotAvatars(ctx, rightCx, avatarCy, data.slot2.players, imgMap, p, s, t, data.slot2.isWinner);

  // Central diagonal-cut VS medallion
  ctx.save();
  ctx.shadowColor = rgba(t, 0.55);
  ctx.shadowBlur = 28;
  drawSkewedPlate(ctx, 540, 738, 128, 98, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = t;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#0B132B';
  ctx.font = "900 46px 'Inter', 'Segoe UI', system-ui, sans-serif";
  ctx.fillText('VS', 540, 789);

  // Skewed nameplates
  const drawNamePlate = (cx: number, slot: MatchFlyerSlot, accent: string) => {
    ctx.save();
    drawSkewedPlate(ctx, cx, 976, 430, 124, 18);
    ctx.fillStyle = 'rgba(11, 19, 43, 0.88)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = slot.isWinner ? t : rgba(accent, 0.85);
    ctx.stroke();
    ctx.restore();

    const plateTitle = slot.seedNumber ? `[${slot.seedNumber}] ${slot.label}` : slot.label;
    ctx.fillStyle = '#FFFFFF';
    drawFittedText(ctx, plateTitle.toUpperCase(), cx, 1038, 384, 34, 20, '800', 2);

    if (slot.isWinner) {
      ctx.save();
      drawSkewedPlate(ctx, cx, 1110, 196, 36, 10);
      ctx.fillStyle = t;
      ctx.fill();
      ctx.fillStyle = getContrastTextColor(t);
      ctx.font = "800 18px 'Inter', 'Segoe UI', system-ui, sans-serif";
      ctx.fillText('GANADOR', cx, 1129);
      ctx.restore();
    }
  };

  drawNamePlate(leftCx, data.slot1, s);
  drawNamePlate(rightCx, data.slot2, s);

  // 4. Scoreboard or Upcoming Match Panel
  const panelY = 1188;
  const panelH = 296;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 36;
  drawSkewedPlate(ctx, 540, panelY, 900, panelH, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = data.isFinished ? '#16A34A' : t;
  ctx.stroke();
  ctx.restore();

  if (data.isFinished || (data.isLive && data.scoreDisplay)) {
    ctx.fillStyle = '#475569';
    ctx.font = "700 22px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('MARCADOR OFICIAL', 540, panelY + 56);

    ctx.fillStyle = '#0B132B';
    drawFittedText(
      ctx,
      data.scoreDisplay || '—',
      540,
      panelY + 150,
      810,
      104,
      48,
      '900',
      1,
    );
  } else {
    ctx.fillStyle = '#475569';
    ctx.font = "700 22px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('FECHA Y SEDE', 540, panelY + 56);

    ctx.fillStyle = '#0B132B';
    drawFittedText(ctx, data.scheduleLine.toUpperCase(), 540, panelY + 130, 800, 56, 30, '900', 1);

    if (data.courtLine) {
      ctx.fillStyle = p;
      drawFittedText(ctx, data.courtLine.toUpperCase(), 540, panelY + 190, 760, 36, 22, '800', 1);
    }
  }

  // Status badge pill
  const badgeBg = data.isFinished
    ? data.statusBadgeText === 'FINALIZADO'
      ? '#16A34A'
      : '#D97706'
    : t;
  const badgeInk = data.isFinished ? '#FFFFFF' : getContrastTextColor(t);
  ctx.save();
  drawSkewedPlate(ctx, 540, panelY + 224, 360, 54, 14);
  ctx.fillStyle = badgeBg;
  ctx.fill();
  ctx.fillStyle = badgeInk;
  ctx.font = "900 24px 'Inter', 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(data.statusBadgeText, 540, panelY + 252);
  ctx.restore();

  // 5. Footer: Tamanaco brand (transparent, prominent) + optional Sponsor
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 1544);
  ctx.lineTo(940, 1544);
  ctx.stroke();

  const tamLogo = imgMap.get(data.tamanacoLogoUrl) ?? null;
  const sponsorLogo = data.sponsorImageUrl ? (imgMap.get(data.sponsorImageUrl) ?? null) : null;

  if (sponsorLogo) {
    // Side-by-side footer
    if (tamLogo) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 18;
      drawImageContain(ctx, tamLogo, 110, 1582, 220, 180);
      ctx.restore();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = "900 26px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('TAMANACO', 344, 1658);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = "700 18px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('ASOCIACIÓN DEPORTIVA', 344, 1694);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = "700 16px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('PRESENTADO POR', 764, 1642);
    ctx.save();
    drawRoundedRectPath(ctx, 646, 1664, 236, 96, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    drawImageContain(ctx, sponsorLogo, 662, 1674, 204, 76);
    ctx.restore();
  } else {
    if (tamLogo) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 18;
      drawImageContain(ctx, tamLogo, 390, 1572, 300, 186);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = "900 32px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('TAMANACO', 540, 1802);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = "700 20px 'Inter', 'Segoe UI', system-ui, sans-serif";
    ctx.fillText('ASOCIACIÓN DEPORTIVA', 540, 1838);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((res) => {
      if (res) resolve(res);
      else reject(new Error('No se pudo generar el archivo PNG del flyer.'));
    }, 'image/png');
  });

  return { blob, hadImageFallback };
}

export function downloadPngBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const objUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objUrl), 250);
}
