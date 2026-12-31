import { fromCents, toCents } from '../../payments/utils/money.util';
import type { Player } from '../../players/entities/player.entity';
import type { Participation } from '../entities/participation.entity';

/**
 * Splits a Doubles fee 50/50 exact in cents. If odd cents, the remainder cent
 * is assigned to Player 1.
 */
export function splitDoublesFee(amount: number): [number, number] {
  const totalCents = toCents(amount);
  const half = Math.floor(totalCents / 2);
  const remainder = totalCents % 2;
  return [fromCents(half + remainder), fromCents(half)];
}

export function formatPlayerShortName(player?: Player | null): string {
  if (!player) return 'Por definir';
  return `${player.firstName} ${player.firstLastname}`.trim();
}

export function formatParticipationLabel(participation?: Participation | null): string {
  if (!participation) return 'Por definir';
  if (participation.player) {
    return formatPlayerShortName(participation.player);
  }
  const pds = participation.double?.playerDoubles ?? [];
  if (pds.length > 0) {
    return pds
      .map((pd) => formatPlayerShortName(pd.player))
      .sort()
      .join(' / ');
  }
  if (participation.player_profileKey) {
    return `Jugador #${participation.player_profileKey}`;
  }
  if (participation.double_doubleKey) {
    return `Pareja #${participation.double_doubleKey}`;
  }
  return `Inscripción #${participation.partKey}`;
}

export function latestDelinquencyStatus(player?: Player | null): string {
  const statuses = player?.playerStatus ?? [];
  if (statuses.length === 0) return 'Al día';
  const sorted = [...statuses].sort((a, b) => {
    const diff =
      new Date(b.playerStatusDate).getTime() - new Date(a.playerStatusDate).getTime();
    return diff !== 0 ? diff : b.playerStatusKey - a.playerStatusKey;
  });
  return sorted[0]?.status?.statusName ?? 'Al día';
}

export function getPlayerRankingInCategory(
  player: Player | null | undefined,
  categoryKey: number,
): number | null {
  const entries = player?.playerTennisCategories ?? [];
  const found = entries.find((e) => e.tennisCategory_catKey === categoryKey);
  if (!found || !found.rankingPosition || found.rankingPosition <= 0) return null;
  return found.rankingPosition;
}

export function latestMatchStatusName(
  records?: Array<{ recordStatusMatchKey: number; dateRecordStatusMatch: Date; matchStatus?: { statusName: string } }> | null,
): string {
  if (!records || records.length === 0) return 'PENDING';
  const sorted = [...records].sort((a, b) => {
    const diff =
      new Date(b.dateRecordStatusMatch).getTime() -
      new Date(a.dateRecordStatusMatch).getTime();
    return diff !== 0 ? diff : b.recordStatusMatchKey - a.recordStatusMatchKey;
  });
  return sorted[0]?.matchStatus?.statusName ?? 'PENDING';
}

export function extractPlayerKeysFromPlayerMatch(
  pm?: {
    player_profileKey?: number | null;
    double?: { playerDoubles?: Array<{ player_profileKey?: number | null }> } | null;
  } | null,
): number[] {
  if (!pm) return [];
  if (pm.player_profileKey != null && Number.isInteger(pm.player_profileKey)) {
    return [pm.player_profileKey];
  }
  const pds = pm.double?.playerDoubles ?? [];
  return [
    ...new Set(
      pds
        .map((pd) => pd.player_profileKey)
        .filter((k): k is number => typeof k === 'number' && Number.isInteger(k) && k > 0),
    ),
  ];
}

export function formatMatchScoreSummary(
  status: string,
  sets?: Array<{
    setNumber: number;
    gamesPlayerOne: number;
    gamesPlayerTwo: number;
    tieBreak?: boolean;
    superTieBreak?: boolean;
    tiePlayerOne?: number | null;
    tiePlayerTwo?: number | null;
  }> | null,
): string | null {
  if (status === 'WALKOVER') return 'W.O.';
  const list = [...(sets ?? [])].sort((a, b) => a.setNumber - b.setNumber);
  const formatted = list.map((s) => {
    if (s.superTieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
      return `${s.tiePlayerOne}-${s.tiePlayerTwo}`;
    }
    const base = `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
    if (s.tieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
      return `${base}(${Math.min(s.tiePlayerOne, s.tiePlayerTwo)})`;
    }
    return base;
  });
  if (status === 'RETIRED') {
    return formatted.length > 0 ? `${formatted.join(', ')} (ret.)` : 'Retiro';
  }
  return formatted.length > 0 ? formatted.join(', ') : null;
}

export function formatPlayerMatchLabel(
  pm?: {
    player?: Player | null;
    double?: { playerDoubles?: Array<{ player?: Player | null }> } | null;
    player_profileKey?: number | null;
    double_doubleKey?: number | null;
  } | null,
): string {
  if (!pm) return 'Por definir';
  if (pm.player) return formatPlayerShortName(pm.player);
  const pds = pm.double?.playerDoubles ?? [];
  if (pds.length > 0) {
    return pds
      .map((pd) => formatPlayerShortName(pd.player))
      .sort()
      .join(' / ');
  }
  if (pm.player_profileKey) return `Jugador #${pm.player_profileKey}`;
  if (pm.double_doubleKey) return `Pareja #${pm.double_doubleKey}`;
  return 'Por definir';
}

