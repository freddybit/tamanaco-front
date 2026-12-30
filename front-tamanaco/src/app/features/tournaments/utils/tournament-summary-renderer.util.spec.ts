import { describe, expect, it } from 'vitest';
import {
  buildTournamentSummaryFilename,
  wrapText,
} from './tournament-summary-renderer.util';

describe('tournament-summary-renderer.util (SPEC-041)', () => {
  it('sanitizes tournament name into a safe PNG filename', () => {
    expect(buildTournamentSummaryFilename('Open Tamanaco — Edición 2026!')).toBe(
      'Resumen_Open_Tamanaco_Edicion_2026.png',
    );
  });

  it('uses fallback name when input is blank', () => {
    expect(buildTournamentSummaryFilename('   ')).toBe('Resumen_Torneo.png');
  });

  it('truncates single-line overflow cleanly with ellipsis instead of dropping rival name', () => {
    const fakeCtx = {
      measureText: (s: string) => ({ width: s.length * 10 }),
    } as unknown as CanvasRenderingContext2D;

    const lines = wrapText(
      fakeCtx,
      'Carlos Mendoza / Luis Díaz vs Ana Pérez / Elena Gómez',
      220,
      1,
    );
    expect(lines.length).toBe(1);
    expect(lines[0].endsWith('…')).toBe(true);
    expect(lines[0].length * 10).toBeLessThanOrEqual(220);

    const twoLines = wrapText(
      fakeCtx,
      'Carlos Mendoza / Luis Díaz vs Ana Pérez / Elena Gómez',
      300,
      2,
    );
    expect(twoLines.length).toBe(2);
    expect(twoLines[1]).toContain('Ana');
  });
});
