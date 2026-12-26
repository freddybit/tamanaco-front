import { computePeriodPresetRange, PERIOD_PRESET_OPTIONS } from './period-presets.util';

describe('period-presets.util (SPEC-027)', () => {
  const fixedNow = new Date(2026, 11, 26); // 2026-12-26 local

  it('exposes the 4 standard Spanish preset labels', () => {
    expect(PERIOD_PRESET_OPTIONS.map((p) => p.label)).toEqual([
      'Mes actual',
      'Últimos 30 días',
      'Año actual',
      'Histórico completo',
    ]);
  });

  it('computes accurate YYYY-MM-DD ranges for each preset', () => {
    expect(computePeriodPresetRange('this_month', fixedNow)).toEqual({
      fromDate: '2026-12-01',
      toDate: '2026-12-26',
    });
    expect(computePeriodPresetRange('last_30_days', fixedNow)).toEqual({
      fromDate: '2026-11-27',
      toDate: '2026-12-26',
    });
    expect(computePeriodPresetRange('this_year', fixedNow)).toEqual({
      fromDate: '2026-01-01',
      toDate: '2026-12-26',
    });
    expect(computePeriodPresetRange('all', fixedNow)).toEqual({
      fromDate: '',
      toDate: '',
    });
  });
});
