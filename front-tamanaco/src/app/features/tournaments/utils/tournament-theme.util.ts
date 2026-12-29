export const DEFAULT_TOURNAMENT_PRIMARY_COLOR = '#041162';
export const DEFAULT_TOURNAMENT_LOGO_URL = '/images/logos/tamanaco-logo.webp';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value: string | null | undefined): boolean {
  if (!value || typeof value !== 'string') return false;
  return HEX_COLOR_REGEX.test(value.trim());
}

export function normalizeHexColor(
  value: string | null | undefined,
): string | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!HEX_COLOR_REGEX.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

function getRelativeLuminance(hexColor: string): number {
  const normalized = normalizeHexColor(hexColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const toLinear = (channel: number) =>
    channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Computes WCAG 2.1 contrast ratio (1..21) between two #RRGGBB colors.
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function blendHex(fromHex: string, toHex: string, factor: number): string {
  const clamped = Math.max(0, Math.min(1, factor));
  const fr = parseInt(fromHex.slice(1, 3), 16);
  const fg = parseInt(fromHex.slice(3, 5), 16);
  const fb = parseInt(fromHex.slice(5, 7), 16);
  const tr = parseInt(toHex.slice(1, 3), 16);
  const tg = parseInt(toHex.slice(3, 5), 16);
  const tb = parseInt(toHex.slice(5, 7), 16);
  const r = Math.round(fr + (tr - fr) * clamped).toString(16).padStart(2, '0');
  const g = Math.round(fg + (tg - fg) * clamped).toString(16).padStart(2, '0');
  const b = Math.round(fb + (tb - fb) * clamped).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`.toUpperCase();
}

/**
 * Returns the closest color to hexColor blended toward targetHex that meets
 * minRatio contrast against surfaceHex. Leaves already-readable colors intact.
 */
export function ensureReadableOnSurface(
  hexColor: string | null | undefined,
  surfaceHex = '#FFFFFF',
  minRatio = 4.5,
  targetHex?: '#0F172A' | '#FFFFFF',
): string {
  const color = normalizeHexColor(hexColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const surface = normalizeHexColor(surfaceHex) ?? '#FFFFFF';
  if (getContrastRatio(color, surface) >= minRatio) {
    return color;
  }
  const target = targetHex ?? getContrastTextColor(surface);
  let low = 0;
  let high = 1;
  let best: string = target;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    const candidate = blendHex(color, target, mid);
    if (getContrastRatio(candidate, surface) >= minRatio) {
      best = candidate;
      high = mid;
    } else {
      low = mid;
    }
  }
  return best;
}

/**
 * Computes accessible text color (#FFFFFF or #0F172A) for any #RRGGBB background
 * using WCAG 2.1 relative luminance.
 */
export function getContrastTextColor(
  hexColor: string | null | undefined,
): '#FFFFFF' | '#0F172A' {
  const normalized = normalizeHexColor(hexColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const contrastWhite = getContrastRatio(normalized, '#FFFFFF');
  const contrastInk = getContrastRatio(normalized, '#0F172A');

  return contrastInk >= contrastWhite ? '#0F172A' : '#FFFFFF';
}

export function resolveTournamentLogoUrl(
  logoUrl?: string | null,
  logo?: string | null,
): string {
  const candidate = (logoUrl || logo || '').trim();
  return candidate || DEFAULT_TOURNAMENT_LOGO_URL;
}

export function buildTournamentThemeVars(tour: {
  primaryColor?: string | null;
  secondaryColor?: string | null;
  tertiaryColor?: string | null;
}): Record<string, string> {
  const primary =
    normalizeHexColor(tour.primaryColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const secondary = normalizeHexColor(tour.secondaryColor) ?? primary;
  const tertiary = normalizeHexColor(tour.tertiaryColor) ?? secondary;
  const contrast = getContrastTextColor(primary);
  const secondaryContrast = getContrastTextColor(secondary);
  const tertiaryContrast = getContrastTextColor(tertiary);
  const heroEnd =
    secondaryContrast === contrast
      ? secondary
      : ensureReadableOnSurface(
          secondary,
          contrast,
          4.5,
          contrast === '#FFFFFF' ? '#0F172A' : '#FFFFFF',
        );
  const pillBg =
    contrast === '#FFFFFF'
      ? 'rgba(255, 255, 255, 0.18)'
      : 'rgba(15, 23, 42, 0.10)';
  const pillBorder =
    contrast === '#FFFFFF'
      ? 'rgba(255, 255, 255, 0.30)'
      : 'rgba(15, 23, 42, 0.18)';

  return {
    '--tour-primary': primary,
    '--tour-secondary': secondary,
    '--tour-tertiary': tertiary,
    '--tour-contrast': contrast,
    '--tour-secondary-contrast': secondaryContrast,
    '--tour-tertiary-contrast': tertiaryContrast,
    '--tour-hero-end': heroEnd,
    '--tour-primary-ink': ensureReadableOnSurface(primary, '#FFFFFF', 5.2, '#0F172A'),
    '--tour-secondary-ink': ensureReadableOnSurface(secondary, '#FFFFFF', 5.2, '#0F172A'),
    '--tour-tertiary-ink': ensureReadableOnSurface(tertiary, '#FFFFFF', 5.2, '#0F172A'),
    '--tour-primary-line': ensureReadableOnSurface(primary, '#FFFFFF', 2.8, '#0F172A'),
    '--tour-secondary-line': ensureReadableOnSurface(secondary, '#FFFFFF', 2.8, '#0F172A'),
    '--tour-tertiary-line': ensureReadableOnSurface(tertiary, '#FFFFFF', 2.8, '#0F172A'),
    '--tour-pill-bg': pillBg,
    '--tour-pill-border': pillBorder,
  };
}
