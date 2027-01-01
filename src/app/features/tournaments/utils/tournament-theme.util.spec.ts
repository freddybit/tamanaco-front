import {
  buildTournamentThemeVars,
  DEFAULT_TOURNAMENT_LOGO_URL,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  ensureReadableOnSurface,
  getContrastRatio,
  getContrastTextColor,
  isValidHexColor,
  normalizeHexColor,
  resolveTournamentLogoUrl,
} from './tournament-theme.util';

describe('tournament-theme.util (SPEC-034)', () => {
  it('validates and normalizes #RRGGBB hex colors', () => {
    expect(isValidHexColor('#041162')).toBe(true);
    expect(isValidHexColor('#facc15')).toBe(true);
    expect(isValidHexColor('blue')).toBe(false);
    expect(isValidHexColor('#12345')).toBe(false);
    expect(normalizeHexColor(' #1e40af ')).toBe('#1E40AF');
    expect(normalizeHexColor('invalid')).toBeNull();
  });

  it('picks WCAG-readable text color for light, mid-tone, and dark backgrounds', () => {
    expect(getContrastTextColor('#FACC15')).toBe('#0F172A');
    expect(getContrastTextColor('#FB923C')).toBe('#0F172A');
    expect(getContrastTextColor('#FFFFFF')).toBe('#0F172A');
    expect(getContrastTextColor('#041162')).toBe('#FFFFFF');
    expect(getContrastTextColor('#1E40AF')).toBe('#FFFFFF');
  });

  it('computes contrast ratio and darkens ultra-light colors for white surfaces', () => {
    expect(getContrastRatio('#041162', '#FFFFFF')).toBeGreaterThan(12);
    expect(ensureReadableOnSurface('#041162', '#FFFFFF', 5.2)).toBe('#041162');
    expect(ensureReadableOnSurface('#15803D', '#FFFFFF', 5.0)).toBe('#15803D');

    const yellowInk = ensureReadableOnSurface('#FEF08A', '#FFFFFF', 5.2);
    const whiteInk = ensureReadableOnSurface('#FFFFFF', '#FFFFFF', 5.2);
    expect(getContrastRatio(yellowInk, '#FFFFFF')).toBeGreaterThanOrEqual(5.2);
    expect(getContrastRatio(whiteInk, '#FFFFFF')).toBeGreaterThanOrEqual(5.2);
  });

  it('builds CSS custom properties with safe WCAG defaults and hero gradient guard', () => {
    const vars = buildTournamentThemeVars({
      primaryColor: '#facc15',
      secondaryColor: null,
      tertiaryColor: '#041162',
    });
    expect(vars['--tour-primary']).toBe('#FACC15');
    expect(vars['--tour-secondary']).toBe('#FACC15');
    expect(vars['--tour-tertiary']).toBe('#041162');
    expect(vars['--tour-contrast']).toBe('#0F172A');
    expect(vars['--tour-secondary-contrast']).toBe('#0F172A');
    expect(vars['--tour-tertiary-contrast']).toBe('#FFFFFF');
    expect(vars['--tour-pill-border']).toBeDefined();
    expect(getContrastRatio(vars['--tour-primary-ink'], '#FFFFFF')).toBeGreaterThanOrEqual(5.2);

    const mixedVars = buildTournamentThemeVars({
      primaryColor: '#041162',
      secondaryColor: '#FEF08A',
      tertiaryColor: '#FFFFFF',
    });
    expect(mixedVars['--tour-contrast']).toBe('#FFFFFF');
    expect(getContrastRatio(mixedVars['--tour-hero-end'], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(mixedVars['--tour-secondary-ink'], '#FFFFFF')).toBeGreaterThanOrEqual(5.2);
    expect(getContrastRatio(mixedVars['--tour-tertiary-ink'], '#FFFFFF')).toBeGreaterThanOrEqual(5.2);
    expect(getContrastRatio(mixedVars['--tour-tertiary-line'], '#FFFFFF')).toBeGreaterThanOrEqual(2.8);

    const fallbackVars = buildTournamentThemeVars({});
    expect(fallbackVars['--tour-primary']).toBe(DEFAULT_TOURNAMENT_PRIMARY_COLOR);
    expect(fallbackVars['--tour-contrast']).toBe('#FFFFFF');
    expect(resolveTournamentLogoUrl(null, null)).toBe(DEFAULT_TOURNAMENT_LOGO_URL);
  });
});
