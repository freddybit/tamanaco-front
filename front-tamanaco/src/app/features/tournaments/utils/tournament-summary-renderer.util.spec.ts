import { describe, expect, it } from 'vitest';
import { buildTournamentSummaryFilename } from './tournament-summary-renderer.util';

describe('tournament-summary-renderer.util (SPEC-041)', () => {
  it('sanitizes tournament name into a safe PNG filename', () => {
    expect(buildTournamentSummaryFilename('Open Tamanaco — Edición 2026!')).toBe(
      'Resumen_Open_Tamanaco_Edicion_2026.png',
    );
  });

  it('uses fallback name when input is blank', () => {
    expect(buildTournamentSummaryFilename('   ')).toBe('Resumen_Torneo.png');
  });
});
