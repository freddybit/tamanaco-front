export const DEFAULT_TOURNAMENT_PRIMARY_COLOR = '#041162';
export const DEFAULT_TOURNAMENT_LOGO_URL = '/images/logos/tamanaco-logo.png';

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

export function hexToRgba(hexColor: string, alpha: number): string {
  const normalized = normalizeHexColor(hexColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  const clamped = Math.min(1, Math.max(0, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

/**
 * Computes accessible text color (#FFFFFF or #0F172A) for any #RRGGBB background
 * using WCAG 2.1 relative luminance.
 */
export function getContrastTextColor(
  hexColor: string | null | undefined,
): '#FFFFFF' | '#0F172A' {
  const normalized = normalizeHexColor(hexColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const toLinear = (channel: number) =>
    channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);

  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  const contrastWhite = (1.0 + 0.05) / (luminance + 0.05);
  const contrastInk = (luminance + 0.05) / (0.00857 + 0.05);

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
  const pillBg =
    contrast === '#FFFFFF'
      ? 'rgba(255, 255, 255, 0.16)'
      : 'rgba(15, 23, 42, 0.10)';

  return {
    '--tour-primary': primary,
    '--tour-secondary': secondary,
    '--tour-tertiary': tertiary,
    '--tour-contrast': contrast,
    '--tour-secondary-contrast': secondaryContrast,
    '--tour-tertiary-contrast': tertiaryContrast,
    '--tour-soft': hexToRgba(primary, 0.09),
    '--tour-secondary-soft': hexToRgba(secondary, 0.12),
    '--tour-border': hexToRgba(primary, 0.3),
    '--tour-pill-bg': pillBg,
  };
}
