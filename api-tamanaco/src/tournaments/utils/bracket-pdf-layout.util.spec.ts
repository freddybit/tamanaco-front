import {
  BRACKET_PDF_PAGE,
  computeBracketPdfPages,
  type PdfBracketMatch,
} from './bracket-pdf-layout.util';

function buildSingleElim(size: number, withThirdPlace = false): PdfBracketMatch[] {
  const matches: PdfBracketMatch[] = [];
  let key = 1;
  const totalRounds = Math.log2(size);
  const byRound: PdfBracketMatch[][] = [];

  for (let r = 1; r <= totalRounds; r++) {
    const count = size / 2 ** r;
    const list: PdfBracketMatch[] = [];
    for (let i = 1; i <= count; i++) {
      const m: PdfBracketMatch = {
        matchKey: key++,
        roundNumber: r,
        matchOrder: i,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        status: r === 1 ? 'COMPLETED' : 'PENDING',
        nextWinnerMatchKey: null,
        nextWinnerSlot: null,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: r === 1 ? i * 10 : null,
        slots: [
          { slotNumber: 1, participationKey: i * 10, label: `Jugador ${i * 2 - 1} / Pareja A`, seedNumber: i === 1 ? 1 : null, entryType: null },
          { slotNumber: 2, participationKey: i * 10 + 1, label: `Jugador ${i * 2} / Pareja B`, seedNumber: null, entryType: null },
        ],
        sets: r === 1 ? [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3 }] : [],
      };
      list.push(m);
      matches.push(m);
    }
    byRound.push(list);
  }

  for (let r = 0; r < byRound.length - 1; r++) {
    const curr = byRound[r];
    const next = byRound[r + 1];
    curr.forEach((m, idx) => {
      const target = next[Math.floor(idx / 2)];
      m.nextWinnerMatchKey = target.matchKey;
      m.nextWinnerSlot = (idx % 2 === 0 ? 1 : 2) as 1 | 2;
    });
  }

  if (withThirdPlace && byRound.length >= 2) {
    const semis = byRound[byRound.length - 2];
    const third: PdfBracketMatch = {
      matchKey: key++,
      roundNumber: totalRounds,
      matchOrder: 2,
      isBye: false,
      isWalkover: false,
      isRetired: false,
      status: 'PENDING',
      nextWinnerMatchKey: null,
      nextWinnerSlot: null,
      nextLoserMatchKey: null,
      nextLoserSlot: null,
      winnerParticipationKey: null,
      slots: [
        { slotNumber: 1, participationKey: null, label: 'Perdedor SF 1', seedNumber: null, entryType: null },
        { slotNumber: 2, participationKey: null, label: 'Perdedor SF 2', seedNumber: null, entryType: null },
      ],
      sets: [],
    };
    semis[0].nextLoserMatchKey = third.matchKey;
    semis[0].nextLoserSlot = 1;
    semis[1].nextLoserMatchKey = third.matchKey;
    semis[1].nextLoserSlot = 2;
    matches.push(third);
  }

  return matches;
}

describe('bracket-pdf-layout.util (SPEC-036 Esc. 3)', () => {
  it('fits an 8-player bracket on a single LETTER Landscape page with connectors', () => {
    const pages = computeBracketPdfPages(buildSingleElim(8), 'Cuadro Final', 'SINGLE_ELIMINATION');
    expect(pages).toHaveLength(1);
    expect(pages[0].nodes).toHaveLength(7);
    expect(pages[0].connectors.length).toBe(6);
    expect(pages[0].rounds.map((r) => r.label)).toEqual(['Cuartos', 'Semifinales', 'Final']);
  });

  it('splits a 32-player bracket across multiple non-overlapping pages with continuation notes', () => {
    const pages = computeBracketPdfPages(buildSingleElim(32), 'Cuadro Principal', 'SINGLE_ELIMINATION');
    expect(pages.length).toBeGreaterThanOrEqual(3);
    expect(pages[0].subtitle).toContain('Mitad Superior');
    expect(pages[1].subtitle).toContain('Mitad Inferior');
    expect(pages[2].subtitle).toContain('Rondas finales');
    expect(pages[0].continuationNote).toBeTruthy();

    for (const page of pages) {
      for (let i = 0; i < page.nodes.length; i++) {
        const a = page.nodes[i];
        expect(a.y).toBeGreaterThanOrEqual(BRACKET_PDF_PAGE.topY);
        expect(a.y + a.height).toBeLessThanOrEqual(BRACKET_PDF_PAGE.bottomLimitY);
        for (let j = i + 1; j < page.nodes.length; j++) {
          const b = page.nodes[j];
          const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
          const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
          expect(overlapX && overlapY).toBe(false);
        }
      }
    }
  });

  it('places 3rd place match on its own dedicated page', () => {
    const pages = computeBracketPdfPages(
      buildSingleElim(8, true),
      'Cuadro Final',
      'SINGLE_ELIMINATION',
    );
    expect(pages).toHaveLength(2);
    expect(pages[1].subtitle).toBe('Partido por el 3er Puesto');
    expect(pages[1].nodes).toHaveLength(1);
    expect(pages[1].rounds[0].label).toBe('3er Puesto');
  });
});
