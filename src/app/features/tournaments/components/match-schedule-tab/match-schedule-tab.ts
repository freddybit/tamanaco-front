import { Component, computed, effect, inject, input, OnInit, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import type { Club } from '../../../../shared/models/club.model';
import type { HeadquartersItem, PitchItem, PitchOriginType } from '../../../../shared/models/venue.model';
import { ClubService } from '../../../../shared/services/club.service';
import { formatPitchLabel, formatPitchVenueLabel, VenueService } from '../../../../shared/services/venue.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import type { MatchNode, MatchRescheduleReason, MatchScheduleStatus } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  formatMatchDate,
  formatMatchTime,
  getEffectiveScheduleStatus,
  isScheduleAutoConfirmed,
  MATCH_SCHEDULE_STATUS_LABELS,
} from '../../utils/tournament-labels.util';

const TERMINAL_STATUSES = new Set(['COMPLETED', 'WALKOVER', 'RETIRED', 'CANCELLED']);

interface ScheduleFormControls {
  originType: FormControl<PitchOriginType>;
  ownerKey: FormControl<number | null>;
  pitchKey: FormControl<number | null>;
  matchDate: FormControl<string>;
  matchTime: FormControl<string>;
}

@Component({
  selector: 'app-match-schedule-tab',
  standalone: true,
  imports: [ReactiveFormsModule, AppIcon],
  templateUrl: './match-schedule-tab.html',
  styleUrl: './match-schedule-tab.css',
})
export class MatchScheduleTab implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly clubService = inject(ClubService);
  private readonly venueService = inject(VenueService);

  readonly tourKey = input.required<number>();
  readonly match = input.required<MatchNode>();
  readonly slot1Label = input.required<string>();
  readonly slot2Label = input.required<string>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  readonly form = new FormGroup<ScheduleFormControls>({
    originType: new FormControl<PitchOriginType>('HEADQUARTERS', { nonNullable: true }),
    ownerKey: new FormControl<number | null>(null, [Validators.required]),
    pitchKey: new FormControl<number | null>(null, [Validators.required]),
    matchDate: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)],
    }),
    matchTime: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/)],
    }),
  });

  readonly clubs = signal<Club[]>([]);
  readonly headquarters = signal<HeadquartersItem[]>([]);
  readonly pitches = signal<PitchItem[]>([]);
  readonly selectedOriginType = signal<PitchOriginType>('HEADQUARTERS');
  readonly selectedOwnerKey = signal<number | null>(null);

  readonly isLoadingCatalogs = signal<boolean>(true);
  readonly catalogError = signal<string | null>(null);
  readonly isSaving = signal<boolean>(false);
  readonly isRescheduling = signal<MatchRescheduleReason | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly submitted = signal<boolean>(false);

  readonly scheduleStatusLabels = MATCH_SCHEDULE_STATUS_LABELS;
  readonly formatPitchLabel = formatPitchLabel;

  readonly ownerOptions = computed<Array<{ key: number; label: string }>>(() => {
    if (this.selectedOriginType() === 'HEADQUARTERS') {
      return this.headquarters().map((hq) => ({ key: hq.headquartersKey, label: hq.name }));
    }
    return this.clubs().map((c) => ({ key: c.clubKey, label: c.clubName }));
  });

  readonly filteredPitches = computed<PitchItem[]>(() => {
    const origin = this.selectedOriginType();
    const ownerKey = this.selectedOwnerKey();
    if (ownerKey == null) return [];
    return this.pitches().filter((p) => {
      if (origin === 'HEADQUARTERS') {
        return p.headquarters_headquartersKey === ownerKey && p.club_clubKey == null;
      }
      return p.club_clubKey === ownerKey && p.headquarters_headquartersKey == null;
    });
  });

  readonly effectiveScheduleStatus = computed<MatchScheduleStatus | null>(() => {
    const m = this.match();
    return getEffectiveScheduleStatus(m.scheduleStatus, m.scheduledAt);
  });

  readonly isAutoConfirmed = computed<boolean>(() => {
    const m = this.match();
    return isScheduleAutoConfirmed(m.scheduleStatus, m.scheduledAt);
  });

  readonly currentPitchVenue = computed<string | null>(() => {
    const pitchKey = this.match().pitchKey;
    if (pitchKey == null) return null;
    const found = this.pitches().find((p) => p.pitchKey === pitchKey);
    return formatPitchVenueLabel(found);
  });

  readonly formattedCurrentDate = computed(() => formatMatchDate(this.match().matchDate));
  readonly formattedCurrentTime = computed(() => formatMatchTime(this.match().matchTime));

  readonly isMatchLocked = computed<boolean>(() => {
    const m = this.match();
    const status = (m.status ?? '').trim().toUpperCase();
    return m.isBye || TERMINAL_STATUSES.has(status);
  });

  readonly isBusy = computed<boolean>(
    () => this.isSaving() || this.isRescheduling() !== null,
  );

  constructor() {
    effect(() => {
      this.match();
      this.pitches();
      this.syncFormFromMatch();
    });
    effect(() => {
      const disabled = this.isMatchLocked() || this.isBusy();
      if (disabled) {
        this.form.controls.matchDate.disable({ emitEvent: false });
        this.form.controls.matchTime.disable({ emitEvent: false });
      } else {
        this.form.controls.matchDate.enable({ emitEvent: false });
        this.form.controls.matchTime.enable({ emitEvent: false });
      }
    });
  }

  ngOnInit(): void {
    this.loadCatalogs();
  }

  loadCatalogs(): void {
    this.isLoadingCatalogs.set(true);
    this.catalogError.set(null);

    forkJoin({
      clubs: this.clubService.findAll(),
      headquarters: this.venueService.getHeadquarters(),
      pitches: this.venueService.getPitches(),
    }).subscribe({
      next: ({ clubs, headquarters, pitches }) => {
        this.clubs.set(clubs ?? []);
        this.headquarters.set(headquarters ?? []);
        this.pitches.set(pitches ?? []);
        this.isLoadingCatalogs.set(false);
        this.syncFormFromMatch();
      },
      error: (err) => {
        this.isLoadingCatalogs.set(false);
        this.catalogError.set(
          err?.error?.message || 'No se pudieron cargar las sedes, clubes y canchas.',
        );
      },
    });
  }

  private syncFormFromMatch(): void {
    const m = this.match();
    this.errorMessage.set(null);
    this.submitted.set(false);

    const matchDate = m.matchDate ?? '';
    const matchTime = formatMatchTime(m.matchTime) ?? '';

    const foundPitch =
      m.pitchKey != null ? this.pitches().find((p) => p.pitchKey === m.pitchKey) ?? null : null;

    if (foundPitch) {
      const originType: PitchOriginType =
        foundPitch.headquarters_headquartersKey != null ? 'HEADQUARTERS' : 'CLUB';
      const ownerKey =
        originType === 'HEADQUARTERS'
          ? foundPitch.headquarters_headquartersKey
          : foundPitch.club_clubKey;

      this.selectedOriginType.set(originType);
      this.selectedOwnerKey.set(ownerKey);
      this.form.setValue(
        {
          originType,
          ownerKey,
          pitchKey: foundPitch.pitchKey,
          matchDate,
          matchTime,
        },
        { emitEvent: false },
      );
      return;
    }

    this.form.patchValue(
      {
        matchDate,
        matchTime,
        pitchKey: m.pitchKey ?? null,
      },
      { emitEvent: false },
    );
  }

  onOriginChange(origin: PitchOriginType): void {
    if (this.selectedOriginType() === origin) return;
    this.selectedOriginType.set(origin);
    this.selectedOwnerKey.set(null);
    this.form.patchValue({ originType: origin, ownerKey: null, pitchKey: null });
    this.errorMessage.set(null);
  }

  onOwnerChange(rawValue: string): void {
    const parsed = rawValue ? Number(rawValue) : null;
    const ownerKey = parsed && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    this.selectedOwnerKey.set(ownerKey);
    this.form.patchValue({ ownerKey, pitchKey: null });
    this.errorMessage.set(null);
  }

  onPitchChange(rawValue: string): void {
    const parsed = rawValue ? Number(rawValue) : null;
    const pitchKey = parsed && Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    this.form.patchValue({ pitchKey });
    this.errorMessage.set(null);
  }

  saveSchedule(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.isMatchLocked()) {
      this.errorMessage.set('No se puede programar un partido finalizado o BYE.');
      return;
    }
    if (this.form.invalid) {
      this.errorMessage.set('Completa origen, cancha, fecha y hora válidas.');
      return;
    }

    const pitchKey = Number(this.form.controls.pitchKey.value);
    const matchDate = this.form.controls.matchDate.value.trim();
    const matchTime = this.form.controls.matchTime.value.trim();

    this.isSaving.set(true);
    this.errorMessage.set(null);

    this.tournamentsService
      .scheduleMatch(this.tourKey(), this.match().matchKey, {
        pitchKey,
        matchDate,
        matchTime,
      })
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.saved.emit();
          this.closed.emit();
        },
        error: (err) => {
          this.isSaving.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo guardar la programación.');
        },
      });
  }

  reschedule(reason: MatchRescheduleReason): void {
    if (this.isMatchLocked() || this.isBusy()) return;

    this.isRescheduling.set(reason);
    this.errorMessage.set(null);

    this.tournamentsService
      .rescheduleMatch(this.tourKey(), this.match().matchKey, reason)
      .subscribe({
        next: () => {
          this.isRescheduling.set(null);
          this.saved.emit();
          this.closed.emit();
        },
        error: (err) => {
          this.isRescheduling.set(null);
          this.errorMessage.set(err?.error?.message || 'No se pudo reprogramar el partido.');
        },
      });
  }
}
