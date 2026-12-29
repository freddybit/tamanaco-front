export interface PdfBracketSlot {
  slotNumber: 1 | 2;
  participationKey: number | null;
  label: string;
  seedNumber: number | null;
  entryType: string | null;
}

export interface PdfBracketSet {
  setNumber: number;
  gamesPlayerOne: number;
  gamesPlayerTwo: number;
  tieBreak?: boolean;
  tiePlayerOne?: number | null;
  tiePlayerTwo?: number | null;
  superTieBreak?: boolean;
}

export interface PdfBracketMatch {
  matchKey: number;
  roundNumber: number;
  matchOrder: number;
  isBye: boolean;
  isWalkover: boolean;
  isRetired: boolean;
  status: string;
  nextWinnerMatchKey: number | null;
  nextWinnerSlot: 1 | 2 | null;
  nextLoserMatchKey: number | null;
  nextLoserSlot: 1 | 2 | null;
  winnerParticipationKey: number | null;
  slots: PdfBracketSlot[];
  sets: PdfBracketSet[];
}

export interface PdfBracketNodeBox {
  match: PdfBracketMatch;
  x: number;
  y: number;
  width: number;
  height: number;
  roundNumber: number;
  isFinal: boolean;
  isThirdPlace: boolean;
}

export interface PdfBracketConnector {
  id: string;
  type: 'winner' | 'loser';
  isAdvanced: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface PdfBracketRoundColumn {
  roundNumber: number;
  label: string;
  x: number;
  width: number;
}

export interface PdfBracketPagePlan {
  pageTitle: string;
  subtitle: string;
  rounds: PdfBracketRoundColumn[];
  nodes: PdfBracketNodeBox[];
  connectors: PdfBracketConnector[];
  continuationNote?: string;
}

export const BRACKET_PDF_PAGE = {
  width: 792, // LETTER Landscape width in pt
  height: 612, // LETTER Landscape height in pt
  margin: 28,
  contentWidth: 792 - 28 * 2, // 736 pt
  topY: 126,
  bottomLimitY: 564,
  roundHeaderHeight: 20,
  maxR1PerPage: 8,
} as const;

function getRoundLabel(
  roundNumber: number,
  maxRound: number,
  isThirdPlace = false,
): string {
  if (isThirdPlace) return '3er Puesto';
  const fromEnd = maxRound - roundNumber;
  if (fromEnd === 0) return 'Final';
  if (fromEnd === 1) return 'Semifinales';
  if (fromEnd === 2) return 'Cuartos';
  if (fromEnd === 3) return 'Octavos';
  return `Ronda ${roundNumber}`;
}

function partitionSubgraphs(matches: PdfBracketMatch[], format: string) {
  const byKey = new Map<number, PdfBracketMatch>(matches.map((m) => [m.matchKey, m]));
  const incomingWinner = new Map<number, number[]>();
  const incomingLoser = new Map<number, number[]>();

  for (const m of matches) {
    if (m.nextWinnerMatchKey != null && byKey.has(m.nextWinnerMatchKey)) {
      const list = incomingWinner.get(m.nextWinnerMatchKey) ?? [];
      list.push(m.matchKey);
      incomingWinner.set(m.nextWinnerMatchKey, list);
    }
    if (m.nextLoserMatchKey != null && byKey.has(m.nextLoserMatchKey)) {
      const list = incomingLoser.get(m.nextLoserMatchKey) ?? [];
      list.push(m.matchKey);
      incomingLoser.set(m.nextLoserMatchKey, list);
    }
  }

  // BFS all nodes reachable via loser edges
  const loserReachable = new Set<number>();
  const queue: number[] = [];
  for (const m of matches) {
    if (m.nextLoserMatchKey != null && byKey.has(m.nextLoserMatchKey)) {
      if (!loserReachable.has(m.nextLoserMatchKey)) {
        loserReachable.add(m.nextLoserMatchKey);
        queue.push(m.nextLoserMatchKey);
      }
    }
  }
  while (queue.length > 0) {
    const currKey = queue.shift()!;
    const curr = byKey.get(currKey);
    if (!curr) continue;
    for (const nextKey of [curr.nextWinnerMatchKey, curr.nextLoserMatchKey]) {
      if (nextKey != null && byKey.has(nextKey) && !loserReachable.has(nextKey)) {
        // Do not pull the grand final reached by winners back into consolation unless both sides come from losers
        const winnerSources = incomingWinner.get(nextKey) ?? [];
        const hasMainWinnerSource = winnerSources.some((src) => !loserReachable.has(src));
        if (!hasMainWinnerSource) {
          loserReachable.add(nextKey);
          queue.push(nextKey);
        }
      }
    }
  }

  const mainMatches: PdfBracketMatch[] = [];
  const thirdPlaceMatches: PdfBracketMatch[] = [];
  const consolationMatches: PdfBracketMatch[] = [];

  for (const m of matches) {
    if (loserReachable.has(m.matchKey)) {
      if (format === 'DOUBLE_ELIMINATION') {
        consolationMatches.push(m);
      } else {
        thirdPlaceMatches.push(m);
      }
    } else {
      mainMatches.push(m);
    }
  }

  // Fallback: detect unlinked 3rd place match sitting beside the Final in single-elimination
  if (
    format === 'SINGLE_ELIMINATION' &&
    thirdPlaceMatches.length === 0 &&
    mainMatches.length >= 4
  ) {
    const maxR = Math.max(...mainMatches.map((m) => m.roundNumber));
    const finalRound = mainMatches.filter((m) => m.roundNumber === maxR);
    if (finalRound.length === 2) {
      const withWinnerIn = finalRound.find((m) => (incomingWinner.get(m.matchKey)?.length ?? 0) > 0);
      const withoutWinnerIn = finalRound.find((m) => (incomingWinner.get(m.matchKey)?.length ?? 0) === 0);
      if (withWinnerIn && withoutWinnerIn) {
        thirdPlaceMatches.push(withoutWinnerIn);
        const idx = mainMatches.findIndex((m) => m.matchKey === withoutWinnerIn.matchKey);
        if (idx >= 0) mainMatches.splice(idx, 1);
      }
    }
  }

  return { mainMatches, thirdPlaceMatches, consolationMatches };
}

function layoutSlice(
  sliceMatches: PdfBracketMatch[],
  options: {
    pageTitle: string;
    subtitle: string;
    globalMaxRound: number;
    isThirdPlace?: boolean;
    continuationNote?: string;
  },
): PdfBracketPagePlan {
  const byRound = new Map<number, PdfBracketMatch[]>();
  for (const m of sliceMatches) {
    const list = byRound.get(m.roundNumber) ?? [];
    list.push(m);
    byRound.set(m.roundNumber, list);
  }
  const roundNumbers = [...byRound.keys()].sort((a, b) => a - b);
  const colCount = Math.max(1, roundNumbers.length);
  const colGap = colCount >= 5 ? 16 : colCount >= 4 ? 22 : 30;
  const maxNodeW = colCount === 1 ? 260 : colCount === 2 ? 240 : 210;
  const computedW =
    (BRACKET_PDF_PAGE.contentWidth - colGap * (colCount - 1)) / colCount;
  const nodeW = Math.min(maxNodeW, Math.max(126, computedW));
  const totalBlockW = colCount * nodeW + Math.max(0, colCount - 1) * colGap;
  const startX =
    BRACKET_PDF_PAGE.margin + Math.max(0, (BRACKET_PDF_PAGE.contentWidth - totalBlockW) / 2);

  const areaTop = BRACKET_PDF_PAGE.topY + BRACKET_PDF_PAGE.roundHeaderHeight + 10;
  const areaHeight = BRACKET_PDF_PAGE.bottomLimitY - areaTop;

  const firstRoundCount = Math.max(
    1,
    ...(roundNumbers.map((rn) => byRound.get(rn)?.length ?? 0)),
  );
  const minGap = 6;
  const idealH = 48;
  const fittedH = (areaHeight - minGap * Math.max(0, firstRoundCount - 1)) / firstRoundCount;
  const nodeH = Math.max(36, Math.min(idealH, fittedH));

  const nodes: PdfBracketNodeBox[] = [];
  const nodeMap = new Map<number, PdfBracketNodeBox>();

  const rounds: PdfBracketRoundColumn[] = roundNumbers.map((rn, idx) => ({
    roundNumber: rn,
    label: getRoundLabel(rn, options.globalMaxRound, Boolean(options.isThirdPlace)),
    x: startX + idx * (nodeW + colGap),
    width: nodeW,
  }));

  roundNumbers.forEach((rn, rIdx) => {
    const list = (byRound.get(rn) ?? []).sort(
      (a, b) => a.matchOrder - b.matchOrder || a.matchKey - b.matchKey,
    );
    const colX = rounds[rIdx].x;
    const cellStep = areaHeight / Math.max(1, list.length);

    list.forEach((match, mIdx) => {
      const incoming = nodes.filter(
        (n) =>
          n.match.nextWinnerMatchKey === match.matchKey ||
          n.match.nextLoserMatchKey === match.matchKey,
      );

      let y: number;
      if (rIdx > 0 && incoming.length >= 2) {
        const avgCenter =
          incoming.reduce((acc, n) => acc + n.y + n.height / 2, 0) / incoming.length;
        y = avgCenter - nodeH / 2;
      } else if (rIdx > 0 && incoming.length === 1) {
        y = incoming[0].y;
      } else {
        y = areaTop + mIdx * cellStep + (cellStep - nodeH) / 2;
      }

      // Clamp to vertical bounds and resolve collisions in the same round column
      y = Math.max(areaTop, Math.min(BRACKET_PDF_PAGE.bottomLimitY - nodeH, y));
      const sameCol = nodes.filter((n) => n.roundNumber === rn);
      for (const prev of sameCol) {
        if (y < prev.y + prev.height + minGap && y + nodeH + minGap > prev.y) {
          y = Math.min(BRACKET_PDF_PAGE.bottomLimitY - nodeH, prev.y + prev.height + minGap);
        }
      }

      const box: PdfBracketNodeBox = {
        match,
        x: colX,
        y,
        width: nodeW,
        height: nodeH,
        roundNumber: rn,
        isFinal:
          !options.isThirdPlace &&
          rn === options.globalMaxRound &&
          match.nextWinnerMatchKey == null,
        isThirdPlace: Boolean(options.isThirdPlace),
      };
      nodes.push(box);
      nodeMap.set(match.matchKey, box);
    });
  });

  const connectors: PdfBracketConnector[] = [];
  for (const n of nodes) {
    const sx = n.x + n.width;
    const sy = n.y + n.height / 2;

    if (n.match.nextWinnerMatchKey != null) {
      const target = nodeMap.get(n.match.nextWinnerMatchKey);
      if (target) {
        const ex = target.x;
        const ey =
          target.y +
          (n.match.nextWinnerSlot === 2 ? target.height * 0.72 : target.height * 0.28);
        const mx = sx + (ex - sx) / 2;
        connectors.push({
          id: `w-${n.match.matchKey}-${target.match.matchKey}`,
          type: 'winner',
          isAdvanced: n.match.winnerParticipationKey != null,
          points: [
            { x: sx, y: sy },
            { x: mx, y: sy },
            { x: mx, y: ey },
            { x: ex, y: ey },
          ],
        });
      }
    }
  }

  return {
    pageTitle: options.pageTitle,
    subtitle: options.subtitle,
    rounds,
    nodes,
    connectors,
    continuationNote: options.continuationNote,
  };
}

/**
 * Generates deterministic, non-overlapping LETTER Landscape PDF page plans
 * for brackets of any size (2..64+), plus dedicated pages for 3rd place and consolation.
 */
export function computeBracketPdfPages(
  matches: PdfBracketMatch[],
  stageName: string,
  stageFormat: string,
): PdfBracketPagePlan[] {
  if (!matches || matches.length === 0) {
    return [];
  }

  const { mainMatches, thirdPlaceMatches, consolationMatches } = partitionSubgraphs(
    matches,
    stageFormat,
  );
  const pages: PdfBracketPagePlan[] = [];

  if (mainMatches.length > 0) {
    const globalMaxRound = Math.max(...mainMatches.map((m) => m.roundNumber));
    const minRound = Math.min(...mainMatches.map((m) => m.roundNumber));
    const r1 = mainMatches
      .filter((m) => m.roundNumber === minRound)
      .sort((a, b) => a.matchOrder - b.matchOrder || a.matchKey - b.matchKey);

    if (r1.length <= BRACKET_PDF_PAGE.maxR1PerPage) {
      pages.push(
        layoutSlice(mainMatches, {
          pageTitle: stageName,
          subtitle: 'Cuadro principal',
          globalMaxRound,
        }),
      );
    } else {
      const byKey = new Map(mainMatches.map((m) => [m.matchKey, m]));
      const chunkCount = Math.ceil(r1.length / BRACKET_PDF_PAGE.maxR1PerPage);
      const includedInChunks = new Set<number>();

      // Determine how many rounds a chunk of 8 R1 matches expands before converging across chunks
      const roundsPerChunk = 3; // 8 -> 4 -> 2 matches per page
      const chunkMaxRound = Math.min(globalMaxRound - 1, minRound + roundsPerChunk - 1);

      for (let c = 0; c < chunkCount; c++) {
        const seedR1 = r1.slice(
          c * BRACKET_PDF_PAGE.maxR1PerPage,
          (c + 1) * BRACKET_PDF_PAGE.maxR1PerPage,
        );
        const sliceMap = new Map<number, PdfBracketMatch>();
        const q = [...seedR1];
        while (q.length > 0) {
          const curr = q.shift()!;
          if (sliceMap.has(curr.matchKey) || curr.roundNumber > chunkMaxRound) continue;
          sliceMap.set(curr.matchKey, curr);
          includedInChunks.add(curr.matchKey);
          if (curr.nextWinnerMatchKey != null) {
            const nxt = byKey.get(curr.nextWinnerMatchKey);
            if (nxt && nxt.roundNumber <= chunkMaxRound) {
              q.push(nxt);
            }
          }
        }

        const blockLabel =
          chunkCount === 2
            ? c === 0
              ? 'Mitad Superior'
              : 'Mitad Inferior'
            : `Bloque ${c + 1} de ${chunkCount}`;
        pages.push(
          layoutSlice([...sliceMap.values()], {
            pageTitle: stageName,
            subtitle: `Cuadro principal — ${blockLabel}`,
            globalMaxRound,
            continuationNote: `Los ganadores de esta hoja avanzan a la página de ${getRoundLabel(chunkMaxRound + 1, globalMaxRound)}.`,
          }),
        );
      }

      const finalRounds = mainMatches.filter((m) => !includedInChunks.has(m.matchKey));
      if (finalRounds.length > 0) {
        pages.push(
          layoutSlice(finalRounds, {
            pageTitle: stageName,
            subtitle: 'Cuadro principal — Rondas finales',
            globalMaxRound,
          }),
        );
      }
    }
  }

  if (thirdPlaceMatches.length > 0) {
    pages.push(
      layoutSlice(thirdPlaceMatches, {
        pageTitle: stageName,
        subtitle: 'Partido por el 3er Puesto',
        globalMaxRound: Math.max(...thirdPlaceMatches.map((m) => m.roundNumber)),
        isThirdPlace: true,
      }),
    );
  }

  if (consolationMatches.length > 0) {
    pages.push(
      layoutSlice(consolationMatches, {
        pageTitle: stageName,
        subtitle: 'Cuadro de Consolación',
        globalMaxRound: Math.max(...consolationMatches.map((m) => m.roundNumber)),
      }),
    );
  }

  return pages;
}
