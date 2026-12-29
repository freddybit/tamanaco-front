import {
  buildTournamentThemeVars,
  DEFAULT_TOURNAMENT_LOGO_URL,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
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

  it('builds CSS custom properties with safe defaults', () => {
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
    expect(vars['--tour-soft']).toBe('rgba(250, 204, 21, 0.09)');
    expect(vars['--tour-border']).toBe('rgba(250, 204, 21, 0.3)');

    const fallbackVars = buildTournamentThemeVars({});
    expect(fallbackVars['--tour-primary']).toBe(DEFAULT_TOURNAMENT_PRIMARY_COLOR);
    expect(fallbackVars['--tour-contrast']).toBe('#FFFFFF');
    expect(resolveTournamentLogoUrl(null, null)).toBe(DEFAULT_TOURNAMENT_LOGO_URL);
  });
});
