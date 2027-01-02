import type {
  EntryType,
  MatchScheduleStatus,
  StageControlMode,
  StageFormat,
  StageLinkType,
  StageStatus,
  TiebreakerCriterion,
  TournamentBranch,
  TournamentModality,
  TournamentStatus,
  TournamentTemplateType,
} from '../models/tournament.model';
import type { IconName } from '../../../shared/ui/atoms/app-icon/icon-registry';

export const TOURNAMENT_STATUS_LABELS: Record<TournamentStatus, string> = {
  DRAFT: 'Borrador',
  OPEN: 'Inscripciones abiertas',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Finalizado',
  CANCELLED: 'Cancelado',
};

export const MODALITY_LABELS: Record<TournamentModality, string> = {
  SINGLES: 'Singles',
  DOUBLES: 'Dobles',
};

export const TOURNAMENT_BRANCH_LABELS: Record<TournamentBranch, string> = {
  MALE: 'Masculino',
  FEMALE: 'Femenino',
  MIXED: 'Mixto',
};

export function normalizePlayerSex(sex?: string | null): 'MALE' | 'FEMALE' | null {
  const value = (sex ?? '').trim().toUpperCase();
  if (value === 'M' || value === 'MASCULINO' || value === 'MALE') return 'MALE';
  if (value === 'F' || value === 'FEMENINO' || value === 'FEMALE') return 'FEMALE';
  return null;
}

export function isPlayerCompatibleWithBranch(
  branch: TournamentBranch | string | null | undefined,
  sex?: string | null,
): boolean {
  const normalizedBranch = (branch ?? 'MIXED').trim().toUpperCase();
  if (normalizedBranch === 'MIXED' || normalizedBranch === '') return true;
  const normalizedSex = normalizePlayerSex(sex);
  if (normalizedBranch === 'MALE') return normalizedSex === 'MALE';
  if (normalizedBranch === 'FEMALE') return normalizedSex === 'FEMALE';
  return true;
}

export function calculatePlayerAge(
  birthday?: string | null,
  referenceDate: Date = new Date(),
): number | null {
  if (!birthday) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthday.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth() + 1;
  const refDay = referenceDate.getUTCDate();

  let age = refYear - year;
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }
  return age < 0 ? null : age;
}

export const STAGE_FORMAT_LABELS: Record<StageFormat, string> = {
  ROUND_ROBIN: 'Grupos (Round-Robin)',
  SINGLE_ELIMINATION: 'Eliminación Directa',
  DOUBLE_ELIMINATION: 'Doble Eliminación / Consolación',
  SWISS: 'Sistema Suizo',
  CUSTOM: 'Personalizado / Libre',
};

export const CONTROL_MODE_LABELS: Record<StageControlMode, string> = {
  AUTO: 'Automático',
  SEMI_MANUAL: 'Semi-manual',
  MANUAL: 'Manual',
};

export const CONTROL_MODE_SHORT_HELP: Record<StageControlMode, string> = {
  AUTO: 'El sistema arma y avanza los cruces.',
  SEMI_MANUAL: 'Genera base y permite ajustar cruces.',
  MANUAL: 'Control total manual de cada partido.',
};

export const STAGE_STATUS_LABELS: Record<StageStatus, string> = {
  DRAFT: 'Borrador',
  READY: 'Listo',
  IN_PROGRESS: 'En juego',
  COMPLETED: 'Completado',
};

export const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  RANKING_BYE: 'Pase por ranking',
  WILDCARD: 'Wildcard',
  QUALIFIED: 'Clasificado',
  MANUAL: 'Manual',
};

export const MATCH_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  COMPLETED: 'Finalizado',
  WALKOVER: 'Walkover',
  RETIRED: 'Retiro',
  BYE: 'BYE',
  CANCELLED: 'Cancelado',
};

export const TIEBREAKER_LABELS: Record<TiebreakerCriterion, string> = {
  POINTS: 'Puntos',
  WINS: 'Victorias',
  HEAD_TO_HEAD: 'Enfrentamiento directo (H2H)',
  SETS_DIFF: 'Diferencia de sets',
  GAMES_DIFF: 'Diferencia de games',
  SETS_WON: 'Sets ganados',
  GAMES_WON: 'Games ganados',
  RANKING: 'Ranking',
  MANUAL: 'Desempate manual',
};

export const ALL_TIEBREAKER_OPTIONS: TiebreakerCriterion[] = [
  'POINTS',
  'WINS',
  'HEAD_TO_HEAD',
  'SETS_DIFF',
  'GAMES_DIFF',
  'SETS_WON',
  'GAMES_WON',
  'RANKING',
  'MANUAL',
];

export const LINK_TYPE_LABELS: Record<StageLinkType, string> = {
  QUALIFIERS: 'Clasificados',
  BEST_RUNNERS_UP: 'Mejores 2°/3°',
  LOSERS: 'Consolación',
  MANUAL: 'Manual',
};

export const STAGE_FORMAT_META: Array<{
  format: StageFormat;
  label: string;
  shortDescription: string;
  bestFor: string;
  icon: IconName;
}> = [
  {
    format: 'ROUND_ROBIN',
    label: 'Grupos (Round-Robin)',
    shortDescription: 'Todos contra todos dentro de uno o varios grupos.',
    bestFor: 'Ligas o fases previas clasificatorias.',
    icon: 'layout-grid',
  },
  {
    format: 'SINGLE_ELIMINATION',
    label: 'Eliminación Directa',
    shortDescription: 'Cuadro knockout con opción de partido por 3er puesto.',
    bestFor: 'Cuadros finales, octavos, cuartos y final.',
    icon: 'trophy',
  },
  {
    format: 'DOUBLE_ELIMINATION',
    label: 'Doble Eliminación',
    shortDescription: 'Cuadro principal más consolación para perdedores.',
    bestFor: 'Garantizar al menos 2 partidos por participante.',
    icon: 'refresh-cw',
  },
  {
    format: 'SWISS',
    label: 'Sistema Suizo',
    shortDescription: 'Rondas progresivas emparejando rivales de igual puntaje.',
    bestFor: 'Muchos inscritos con pocas rondas disponibles.',
    icon: 'sliders',
  },
  {
    format: 'CUSTOM',
    label: 'Personalizado / Libre',
    shortDescription: 'Crea y asigna cada partido o cruce manualmente.',
    bestFor: 'Exhibiciones, repechajes o formatos especiales.',
    icon: 'sparkles',
  },
];

export const CONTROL_MODE_META: Array<{
  mode: StageControlMode;
  label: string;
  description: string;
  icon: IconName;
}> = [
  {
    mode: 'AUTO',
    label: 'Automático',
    description: 'El motor genera cruces y promueve ganadores automáticamente.',
    icon: 'sparkles',
  },
  {
    mode: 'SEMI_MANUAL',
    label: 'Semi-manual',
    description: 'Genera el cuadro base y permite intercambios o ajustes manuales.',
    icon: 'sliders',
  },
  {
    mode: 'MANUAL',
    label: 'Manual',
    description: 'Control total del organizador sobre cruces, slots y avances.',
    icon: 'pencil',
  },
];

export const TEMPLATE_OPTIONS: Array<{
  id: TournamentTemplateType;
  label: string;
  description: string;
}> = [
  {
    id: 'GROUPS_TO_KNOCKOUT',
    label: 'Grupos → Eliminación Directa',
    description: 'Fase de grupos serpentina seguida de cuadro final con 3er puesto opcional.',
  },
  {
    id: 'SINGLE_ELIMINATION',
    label: 'Eliminación Directa',
    description: 'Cuadro clásico potencia de 2 con byes automáticos para mejores seeds.',
  },
  {
    id: 'ROUND_ROBIN',
    label: 'Solo Grupos (Round-Robin)',
    description: 'Todos contra todos a 1 o 2 vueltas con desempates configurables.',
  },
  {
    id: 'QUALY_TO_MAIN',
    label: 'Qualy → Cuadro Principal',
    description: 'Fase clasificatoria enlazada al cuadro principal con opción de pases directos.',
  },
  {
    id: 'DOUBLE_ELIMINATION',
    label: 'Doble Eliminación / Consolación',
    description: 'Cuadro principal + cuadro de perdedores conectado hacia la gran final.',
  },
  {
    id: 'SWISS',
    label: 'Sistema Suizo',
    description: 'Rondas progresivas emparejando rivales de puntaje similar sin repetir cruces.',
  },
];

export function splitDoublesPreview(amount: number): [number, number] {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
  const half = Math.floor(safe / 2);
  const rem = safe % 2;
  return [(half + rem) / 100, half / 100];
}

export function formatSetSummary(
  sets: Array<{
    gamesPlayerOne: number;
    gamesPlayerTwo: number;
    tieBreak?: boolean;
    superTieBreak?: boolean;
    tiePlayerOne?: number | null;
    tiePlayerTwo?: number | null;
  }>,
): string {
  if (!sets || sets.length === 0) return '';
  return sets
    .map((s) => {
      if (s.superTieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
        return `${s.tiePlayerOne}-${s.tiePlayerTwo}`;
      }
      const base = `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
      if (s.tieBreak && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
        return `${base}(${Math.min(s.tiePlayerOne, s.tiePlayerTwo)})`;
      }
      return base;
    })
    .join(' ');
}

export const SCHEDULE_AUTO_CONFIRM_WINDOW_MS = 24 * 60 * 60 * 1000;

export const MATCH_SCHEDULE_STATUS_LABELS: Record<MatchScheduleStatus, string> = {
  PENDING_CONFIRMATION: 'Pendiente de confirmación',
  CONFIRMED: 'Horario confirmado',
  DECLINED: 'Horario rechazado',
};

export function formatMatchDate(matchDate?: string | null): string | null {
  if (!matchDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(matchDate.trim());
  if (!match) return null;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatMatchTime(matchTime?: string | null): string | null {
  if (!matchTime) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(matchTime.trim());
  if (!match) return null;
  return `${match[1]}:${match[2]}`;
}

export function isScheduleAutoConfirmed(
  scheduleStatus?: MatchScheduleStatus | null,
  scheduledAt?: string | null,
  nowMs: number = Date.now(),
): boolean {
  if (scheduleStatus !== 'PENDING_CONFIRMATION' || !scheduledAt) return false;
  const scheduledMs = Date.parse(scheduledAt);
  if (!Number.isFinite(scheduledMs)) return false;
  return nowMs - scheduledMs >= SCHEDULE_AUTO_CONFIRM_WINDOW_MS;
}

export function getEffectiveScheduleStatus(
  scheduleStatus?: MatchScheduleStatus | null,
  scheduledAt?: string | null,
  nowMs: number = Date.now(),
): MatchScheduleStatus | null {
  if (!scheduleStatus) return null;
  if (isScheduleAutoConfirmed(scheduleStatus, scheduledAt, nowMs)) {
    return 'CONFIRMED';
  }
  return scheduleStatus;
}

export function hasPlayerConfirmedSchedule(
  match: { slot1ConfirmedAt?: string | null; slot2ConfirmedAt?: string | null },
  mySlot?: 1 | 2 | null,
): boolean {
  if (mySlot === 1) return Boolean(match.slot1ConfirmedAt);
  if (mySlot === 2) return Boolean(match.slot2ConfirmedAt);
  return false;
}

export function canPlayerRespondToSchedule(
  match: {
    status?: string;
    isBye?: boolean;
    scheduleStatus?: MatchScheduleStatus | null;
    scheduledAt?: string | null;
    slot1ConfirmedAt?: string | null;
    slot2ConfirmedAt?: string | null;
  },
  mySlot?: 1 | 2 | null,
  nowMs: number = Date.now(),
): boolean {
  if (mySlot !== 1 && mySlot !== 2) return false;
  if (match.isBye) return false;
  const status = (match.status ?? '').trim().toUpperCase();
  if (status !== 'PENDING' && status !== 'IN_PROGRESS') return false;
  if (match.scheduleStatus !== 'PENDING_CONFIRMATION') return false;
  if (isScheduleAutoConfirmed(match.scheduleStatus, match.scheduledAt, nowMs)) return false;
  return !hasPlayerConfirmedSchedule(match, mySlot);
}
