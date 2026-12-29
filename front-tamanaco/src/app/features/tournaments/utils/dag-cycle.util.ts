import type { StageLinkType } from '../models/tournament.model';

export interface DagEdge {
  sourceStageKey: number;
  targetStageKey: number;
}

/**
 * Pure DFS cycle detector mirroring api-tamanaco/src/tournaments/utils/dag-validator.util.ts.
 * Returns true if adding (sourceStageKey -> targetStageKey) creates a cycle or self-loop.
 */
export function wouldCreateCycle(
  existingEdges: DagEdge[],
  sourceStageKey: number,
  targetStageKey: number,
): boolean {
  if (sourceStageKey === targetStageKey) return true;

  const adjacency = new Map<number, number[]>();
  for (const edge of existingEdges) {
    const list = adjacency.get(edge.sourceStageKey) ?? [];
    list.push(edge.targetStageKey);
    adjacency.set(edge.sourceStageKey, list);
  }

  const visited = new Set<number>();
  const stack: number[] = [targetStageKey];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === sourceStageKey) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        stack.push(next);
      }
    }
  }

  return false;
}

export function wouldDuplicateLink(
  existingEdges: DagEdge[],
  sourceStageKey: number,
  targetStageKey: number,
): boolean {
  return existingEdges.some(
    (e) => e.sourceStageKey === sourceStageKey && e.targetStageKey === targetStageKey,
  );
}

export function describeLinkNaturalLanguage(
  sourceName: string,
  targetName: string,
  linkType: StageLinkType,
): string {
  switch (linkType) {
    case 'QUALIFIERS':
      return `Los clasificados de "${sourceName}" avanzan hacia "${targetName}".`;
    case 'BEST_RUNNERS_UP':
      return `Los mejores 2°/3° de "${sourceName}" avanzan hacia "${targetName}".`;
    case 'LOSERS':
      return `Quienes caen en "${sourceName}" pasan al cuadro de consolación "${targetName}".`;
    case 'MANUAL':
    default:
      return `El organizador moverá manualmente participantes de "${sourceName}" hacia "${targetName}".`;
  }
}
