import type {
  TournamentSummaryPodiumEntry,
  TournamentSummaryResponse,
} from '../models/tournament.model';
import {
  FLYER_HEIGHT,
  FLYER_WIDTH,
  getPersonInitials,
  loadImageSafeForCanvas,
} from './match-flyer-renderer.util';
import {
  DEFAULT_TOURNAMENT_LOGO_URL,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  getContrastTextColor,
  normalizeHexColor,
  resolveTournamentLogoUrl,
} from './tournament-theme.util';

export function buildTournamentSummaryFilename(tourName: string): string {
  const clean = (tourName || 'Torneo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);
  return `Resumen_${clean || 'Torneo'}.png`;
}

function formatDateRange(startIso: string | null, endIso: string | null): string {
  const fmt = (iso: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-VE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  };
  const s = fmt(startIso);
  const e = fmt(endIso);
  if (s && e) return `${s} — ${e}`;
  return s || e || '';
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const clean = (text || '').trim();
  if (!clean || ctx.measureText(clean).width <= maxWidth) return clean;
  const ellipsis = '…';
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${clean.slice(0, mid).trimEnd()}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${clean.slice(0, lo).trimEnd()}${ellipsis}` : ellipsis;
}

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const clean = (text || '').trim();
  if (!clean) return [''];
  if (maxLines <= 1) {
    return [truncateToWidth(ctx, clean, maxWidth)];
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(truncateToWidth(ctx, current, maxWidth));
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        current = truncateToWidth(ctx, rest, maxWidth);
        break;
      }
      current = words[i];
    }
  }
  lines.push(truncateToWidth(ctx, current, maxWidth));
  return lines;
}

async function drawCircularAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  photoUrl: string | null,
  initials: string,
  accentColor: string,
  bgColor: string,
  blobLoader?: (url: string) => Promise<Blob | null>,
): Promise<boolean> {
  let fellBack = false;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = accentColor;
  ctx.stroke();
  ctx.clip();

  if (photoUrl) {
    const img = await loadImageSafeForCanvas(photoUrl, blobLoader);
    if (img) {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const scale = Math.max((radius * 2) / iw, (radius * 2) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
      return false;
    }
    fellBack = true;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(radius * 0.68)}px Inter, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, cx, cy + 2);
  ctx.restore();
  return fellBack;
}

async function drawPodiumCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  badge: string,
  entry: TournamentSummaryPodiumEntry | null,
  accentColor: string,
  highlight: boolean,
  blobLoader?: (url: string) => Promise<Blob | null>,
): Promise<boolean> {
  let hadFallback = false;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 32);
  ctx.fillStyle = highlight ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.09)';
  ctx.fill();
  ctx.lineWidth = highlight ? 4 : 2;
  ctx.strokeStyle = highlight ? accentColor : 'rgba(255,255,255,0.22)';
  ctx.stroke();

  // Badge pill
  ctx.font = '800 24px Inter, system-ui, sans-serif';
  const pillW = Math.max(210, ctx.measureText(badge).width + 52);
  roundRectPath(ctx, x + 36, y + 28, pillW, 48, 24);
  ctx.fillStyle = highlight ? accentColor : 'rgba(255,255,255,0.2)';
  ctx.fill();
  ctx.fillStyle = highlight ? getContrastTextColor(accentColor) : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, x + 36 + pillW / 2, y + 53);

  const players = entry?.players ?? [];
  const avatarR = highlight ? 64 : 52;
  const centerY = y + h * 0.62;
  if (players.length >= 2) {
    const f1 = await drawCircularAvatar(
      ctx,
      x + 92,
      centerY,
      avatarR - 8,
      players[0].photoUrl,
      getPersonInitials(players[0].fullName),
      accentColor,
      'rgba(11,19,43,0.9)',
      blobLoader,
    );
    const f2 = await drawCircularAvatar(
      ctx,
      x + 158,
      centerY,
      avatarR - 8,
      players[1].photoUrl,
      getPersonInitials(players[1].fullName),
      accentColor,
      'rgba(11,19,43,0.9)',
      blobLoader,
    );
    hadFallback = f1 || f2;
  } else {
    const label = entry?.label ?? 'Por definir';
    hadFallback = await drawCircularAvatar(
      ctx,
      x + 106,
      centerY,
      avatarR,
      players[0]?.photoUrl ?? null,
      entry ? getPersonInitials(label) : '?',
      accentColor,
      'rgba(11,19,43,0.9)',
      blobLoader,
    );
  }

  const textX = players.length >= 2 ? x + 236 : x + 200;
  const textMaxW = w - (textX - x) - 36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = entry ? '#FFFFFF' : 'rgba(255,255,255,0.68)';
  ctx.font = highlight
    ? '800 44px Inter, system-ui, sans-serif'
    : '700 36px Inter, system-ui, sans-serif';
  const lines = wrapText(ctx, entry?.label ?? 'Por definir', textMaxW, 2);
  const lineH = highlight ? 52 : 44;
  const startY = centerY - ((lines.length - 1) * lineH) / 2;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, textX, startY + idx * lineH);
  });

  ctx.restore();
  return hadFallback;
}

export async function renderTournamentSummaryToPngBlob(
  summary: TournamentSummaryResponse,
  blobLoader?: (url: string) => Promise<Blob | null>,
): Promise<{ blob: Blob; hadImageFallback: boolean }> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas no disponible fuera del navegador');
  }
  const canvas = document.createElement('canvas');
  canvas.width = FLYER_WIDTH;
  canvas.height = FLYER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D no disponible');
  }

  let hadImageFallback = false;
  const primary =
    normalizeHexColor(summary.tournament.primaryColor) ??
    DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const secondary = normalizeHexColor(summary.tournament.secondaryColor) ?? '#0EA5E9';
  const tertiary = normalizeHexColor(summary.tournament.tertiaryColor) ?? '#FACC15';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, FLYER_WIDTH, FLYER_HEIGHT);
  grad.addColorStop(0, primary);
  grad.addColorStop(0.55, '#0B132B');
  grad.addColorStop(1, secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FLYER_WIDTH, FLYER_HEIGHT);

  // Subtle decorative glow circles
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = tertiary;
  ctx.beginPath();
  ctx.arc(FLYER_WIDTH - 90, 210, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.arc(110, FLYER_HEIGHT - 260, 290, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Status badge pill
  const topBadge = summary.isPreliminary ? 'RESUMEN PRELIMINAR' : 'RESUMEN OFICIAL';
  ctx.font = '800 26px Inter, system-ui, sans-serif';
  const badgeW = Math.max(320, ctx.measureText(topBadge).width + 64);
  roundRectPath(ctx, (FLYER_WIDTH - badgeW) / 2, 74, badgeW, 56, 28);
  ctx.fillStyle = summary.isPreliminary ? tertiary : '#22C55E';
  ctx.fill();
  ctx.fillStyle = summary.isPreliminary ? getContrastTextColor(tertiary) : '#052E16';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(topBadge, FLYER_WIDTH / 2, 103);

  // Tournament logo
  const logoUrl = resolveTournamentLogoUrl(
    summary.tournament.logoUrl,
    summary.tournament.logo,
  );
  const logoImg = await loadImageSafeForCanvas(logoUrl, blobLoader);
  if (logoImg) {
    const size = 132;
    const lw = logoImg.naturalWidth || logoImg.width || 1;
    const lh = logoImg.naturalHeight || logoImg.height || 1;
    ctx.save();
    roundRectPath(ctx, (FLYER_WIDTH - size) / 2, 158, size, size, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.clip();
    const scale = Math.min((size - 16) / lw, (size - 16) / lh);
    const dw = lw * scale;
    const dh = lh * scale;
    ctx.drawImage(logoImg, (FLYER_WIDTH - dw) / 2, 158 + (size - dh) / 2, dw, dh);
    ctx.restore();
  }

  // Tournament title & subtitle
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '900 58px Inter, system-ui, sans-serif';
  const titleLines = wrapText(ctx, summary.tournament.tourName, FLYER_WIDTH - 128, 2);
  let cursorY = 352;
  titleLines.forEach((ln) => {
    ctx.fillText(ln, FLYER_WIDTH / 2, cursorY);
    cursorY += 68;
  });

  const metaParts = [
    summary.tournament.modality === 'DOUBLES' ? 'DOBLES' : 'SINGLES',
    summary.tournament.categoryName || '',
    formatDateRange(summary.tournament.startDate, summary.tournament.endDate),
  ].filter(Boolean);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '600 28px Inter, system-ui, sans-serif';
  ctx.fillText(metaParts.join(' · ').toUpperCase(), FLYER_WIDTH / 2, cursorY + 14);

  // Podium cards
  const padX = 72;
  const cardW = FLYER_WIDTH - padX * 2;
  let y = Math.max(520, cursorY + 72);

  if (
    await drawPodiumCard(
      ctx,
      padX,
      y,
      cardW,
      250,
      'CAMPEÓN',
      summary.champion,
      tertiary,
      true,
      blobLoader,
    )
  ) {
    hadImageFallback = true;
  }
  y += 278;

  if (
    await drawPodiumCard(
      ctx,
      padX,
      y,
      cardW,
      210,
      'FINALISTA',
      summary.runnerUp,
      secondary,
      false,
      blobLoader,
    )
  ) {
    hadImageFallback = true;
  }
  y += 248;

  // Closest match card
  roundRectPath(ctx, padX, y, cardW, 250, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = tertiary;
  ctx.font = '800 24px Inter, system-ui, sans-serif';
  ctx.fillText('PARTIDO MÁS CERRADO', padX + 40, y + 48);

  if (summary.closestMatch) {
    const cm = summary.closestMatch;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillText(
      `${cm.stageName} · RONDA ${cm.roundNumber}`.toUpperCase(),
      padX + 40,
      y + 84,
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px Inter, system-ui, sans-serif';
    const matchup = wrapText(ctx, `${cm.slot1Label} vs ${cm.slot2Label}`, cardW - 80, 2);
    if (matchup.length >= 2) {
      ctx.font = '800 30px Inter, system-ui, sans-serif';
      ctx.fillText(matchup[0], padX + 40, y + 126);
      ctx.fillText(matchup[1], padX + 40, y + 160);
      ctx.font = '900 44px Inter, system-ui, sans-serif';
      ctx.fillText(cm.scoreFormatted, padX + 40, y + 214);
    } else {
      ctx.fillText(matchup[0], padX + 40, y + 136);
      ctx.font = '900 48px Inter, system-ui, sans-serif';
      ctx.fillText(cm.scoreFormatted, padX + 40, y + 202);
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 30px Inter, system-ui, sans-serif';
    ctx.fillText('Sin partidos con marcador aún', padX + 40, y + 146);
  }
  y += 288;

  // 2x2 metrics grid
  const gap = 24;
  const tileW = (cardW - gap) / 2;
  const tileH = 152;
  const metrics = [
    { label: 'PARTIDOS JUGADOS', value: String(summary.totals.matchesPlayed) },
    { label: 'INSCRITOS', value: String(summary.participantsCount) },
    { label: 'SETS DISPUTADOS', value: String(summary.totals.totalSets) },
    { label: 'GAMES TOTALES', value: String(summary.totals.totalGames) },
  ];

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = padX + col * (tileW + gap);
    const ty = y + row * (tileH + gap);
    roundRectPath(ctx, tx, ty, tileW, tileH, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 54px Inter, system-ui, sans-serif';
    ctx.fillText(m.value, tx + tileW / 2, ty + 68);
    ctx.fillStyle = 'rgba(255,255,255,0.76)';
    ctx.font = '700 20px Inter, system-ui, sans-serif';
    ctx.fillText(m.label, tx + tileW / 2, ty + 118);
  });

  // Footer with optional sponsor + Tamanaco brand seal
  const footerY = FLYER_HEIGHT - 132;
  if (summary.tournament.sponsorImageUrl) {
    const spImg = await loadImageSafeForCanvas(
      summary.tournament.sponsorImageUrl,
      blobLoader,
    );
    if (spImg) {
      const sw = spImg.naturalWidth || spImg.width || 1;
      const sh = spImg.naturalHeight || spImg.height || 1;
      const maxH = 62;
      const scale = Math.min(200 / sw, maxH / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      ctx.drawImage(spImg, FLYER_WIDTH - padX - dw, footerY - dh / 2, dw, dh);
    } else {
      hadImageFallback = true;
    }
  }

  const tamanacoImg = await loadImageSafeForCanvas(DEFAULT_TOURNAMENT_LOGO_URL);
  if (tamanacoImg) {
    ctx.drawImage(tamanacoImg, padX, footerY - 36, 72, 72);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  ctx.fillText('Tamanaco Asociación Deportiva', padX + 90, footerY - 8);
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.font = '500 20px Inter, system-ui, sans-serif';
  ctx.fillText('Gestión de Torneos de Tenis', padX + 90, footerY + 22);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo exportar la imagen PNG.'))),
      'image/png',
    );
  });
  return { blob, hadImageFallback };
}
