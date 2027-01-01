export type PeriodPreset = 'this_month' | 'last_30_days' | 'this_year' | 'all';

export interface PeriodPresetOption {
  id: PeriodPreset;
  label: string;
}

export const PERIOD_PRESET_OPTIONS: PeriodPresetOption[] = [
  { id: 'this_month', label: 'Mes actual' },
  { id: 'last_30_days', label: 'Últimos 30 días' },
  { id: 'this_year', label: 'Año actual' },
  { id: 'all', label: 'Histórico completo' },
];

function formatDateIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computePeriodPresetRange(
  preset: PeriodPreset,
  now: Date = new Date(),
): { fromDate: string; toDate: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === 'all') {
    return { fromDate: '', toDate: '' };
  }
  if (preset === 'this_month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { fromDate: formatDateIso(start), toDate: formatDateIso(today) };
  }
  if (preset === 'last_30_days') {
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    return { fromDate: formatDateIso(start), toDate: formatDateIso(today) };
  }
  // this_year
  const start = new Date(today.getFullYear(), 0, 1);
  return { fromDate: formatDateIso(start), toDate: formatDateIso(today) };
}
