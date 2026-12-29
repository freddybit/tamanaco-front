import {
  mixHexWithWhite,
  normalizePdfAccent,
  PDF_COLORS,
  pickReadableInkOnLight,
  pickReadableTextColor,
  sanitizeDownloadFilename,
} from './pdf-layout.util';

describe('pdf-layout.util (SPEC-036)', () => {
  it('normalizes valid hex accents and falls back to institutional navy', () => {
    expect(normalizePdfAccent('#1e40af')).toBe('#1E40AF');
    expect(normalizePdfAccent('invalid')).toBe(PDF_COLORS.navy);
    expect(normalizePdfAccent(null)).toBe(PDF_COLORS.navy);
    expect(normalizePdfAccent('#123')).toBe(PDF_COLORS.navy);
  });

  it('picks readable text color based on WCAG luminance (Scenario 4)', () => {
    expect(pickReadableTextColor('#FACC15')).toBe('#0F172A');
    expect(pickReadableTextColor('#FFFFFF')).toBe('#0F172A');
    expect(pickReadableTextColor('#041162')).toBe('#FFFFFF');
    expect(pickReadableTextColor('#1E40AF')).toBe('#FFFFFF');
  });

  it('mixes hex colors with white and ensures readable ink on light backgrounds', () => {
    expect(mixHexWithWhite('#000000', 0)).toBe('#000000');
    expect(mixHexWithWhite('#000000', 1)).toBe('#FFFFFF');
    expect(mixHexWithWhite('#041162', 0.9)).toBe('#E6E7EF');
    expect(pickReadableInkOnLight('#FACC15')).toBe(PDF_COLORS.ink);
    expect(pickReadableInkOnLight('#1E40AF')).toBe('#1E40AF');
  });

  it('sanitizes download filenames safely', () => {
    expect(sanitizeDownloadFilename('Copa Tamanaco / 7ma 2026', 'pdf')).toBe(
      'Copa-Tamanaco-7ma-2026.pdf',
    );
    expect(sanitizeDownloadFilename('Tablas Fase de Grupos — Año', 'pdf')).toBe(
      'Tablas-Fase-de-Grupos-Ano.pdf',
    );
  });
});
