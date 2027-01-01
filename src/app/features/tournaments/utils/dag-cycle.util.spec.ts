import {
  describeLinkNaturalLanguage,
  wouldCreateCycle,
  wouldDuplicateLink,
} from './dag-cycle.util';

describe('dag-cycle.util (SPEC-035)', () => {
  it('detects direct, indirect and self-loop cycles (Scenario 2)', () => {
    const edges = [
      { sourceStageKey: 1, targetStageKey: 2 },
      { sourceStageKey: 2, targetStageKey: 3 },
    ];
    expect(wouldCreateCycle(edges, 1, 1)).toBe(true);
    expect(wouldCreateCycle(edges, 2, 1)).toBe(true);
    expect(wouldCreateCycle(edges, 3, 1)).toBe(true);
    expect(wouldCreateCycle(edges, 1, 3)).toBe(false);
    expect(wouldCreateCycle(edges, 3, 4)).toBe(false);
  });

  it('detects duplicate edges accurately', () => {
    const edges = [{ sourceStageKey: 1, targetStageKey: 2 }];
    expect(wouldDuplicateLink(edges, 1, 2)).toBe(true);
    expect(wouldDuplicateLink(edges, 2, 1)).toBe(false);
  });

  it('builds readable Spanish link descriptions', () => {
    expect(describeLinkNaturalLanguage('Grupos', 'Final', 'QUALIFIERS')).toContain('clasificados');
    expect(describeLinkNaturalLanguage('Grupos', 'Final', 'BEST_RUNNERS_UP')).toContain('mejores');
    expect(describeLinkNaturalLanguage('Cuadro', 'Consolación', 'LOSERS')).toContain('consolación');
    expect(describeLinkNaturalLanguage('A', 'B', 'MANUAL')).toContain('manualmente');
  });
});
