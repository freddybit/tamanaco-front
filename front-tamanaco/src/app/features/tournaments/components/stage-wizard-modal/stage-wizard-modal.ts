import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import type {
  ParticipationDetail,
  StageConfig,
  StageControlMode,
  StageFormat,
  StageLinkType,
  TiebreakerCriterion,
  TournamentStageLink,
  TournamentStageNode,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  describeLinkNaturalLanguage,
  wouldCreateCycle,
  wouldDuplicateLink,
} from '../../utils/dag-cycle.util';
import {
  ALL_TIEBREAKER_OPTIONS,
  CONTROL_MODE_META,
  LINK_TYPE_LABELS,
  STAGE_FORMAT_META,
  TIEBREAKER_LABELS,
} from '../../utils/tournament-labels.util';

interface PendingLinkDraft {
  id: number;
  direction: 'INCOMING' | 'OUTGOING';
  otherStageKey: number;
  linkType: StageLinkType;
}

const DEFAULT_TBS: TiebreakerCriterion[] = [
  'POINTS',
  'HEAD_TO_HEAD',
  'SETS_DIFF',
  'GAMES_DIFF',
  'RANKING',
  'MANUAL',
];

@Component({
  selector: 'app-stage-wizard-modal',
  imports: [ReactiveFormsModule, FormsModule, FinanceModal, AppIcon],
  templateUrl: './stage-wizard-modal.html',
  styleUrl: './stage-wizard-modal.css',
})
export class StageWizardModal {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);

  readonly open = input.required<boolean>();
  readonly mode = input<'create' | 'edit'>('create');
  readonly tourKey = input.required<number>();
  readonly editingStage = input<TournamentStageNode | null>(null);
  readonly existingStages = input<TournamentStageNode[]>([]);
  readonly existingLinks = input<TournamentStageLink[]>([]);
  readonly participations = input<ParticipationDetail[]>([]);
  readonly nextOrder = input<number>(1);

  readonly closed = output<void>();
  readonly saved = output<void>();

  readonly formatMeta = STAGE_FORMAT_META;
  readonly controlMeta = CONTROL_MODE_META;
  readonly tiebreakerLabels = TIEBREAKER_LABELS;
  readonly linkTypeLabels = LINK_TYPE_LABELS;
  readonly allTiebreakers = ALL_TIEBREAKER_OPTIONS;

  readonly step = signal<1 | 2 | 3 | 4>(1);
  readonly busy = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly partialWarning = signal<string | null>(null);

  // Partial-failure resilience state (RN-1)
  readonly createdStageKey = signal<number | null>(null);
  readonly participantsDone = signal<boolean>(false);
  readonly pendingLinks = signal<PendingLinkDraft[]>([]);

  readonly basicForm = new FormGroup({
    stageName: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    format: new FormControl<StageFormat>('ROUND_ROBIN', { nonNullable: true }),
    controlMode: new FormControl<StageControlMode>('SEMI_MANUAL', { nonNullable: true }),
  });

  readonly rulesForm = new FormGroup({
    groupCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)] }),
    roundsPerPair: new FormControl<number>(1, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(2), Validators.pattern(/^\d+$/)] }),
    advanceCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)] }),
    bestRunnersUpCount: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)] }),
    pointsWin: new FormControl<number>(3, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsLoss: new FormControl<number>(1, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsWalkoverWin: new FormControl<number>(3, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsWalkoverLoss: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    hasThirdPlaceMatch: new FormControl<boolean>(false, { nonNullable: true }),
    includeConsolation: new FormControl<boolean>(false, { nonNullable: true }),
    doublesSeedingMode: new FormControl<'SUM' | 'AVG' | 'MANUAL'>('AVG', { nonNullable: true }),
  });

  readonly tiebreakers = signal<TiebreakerCriterion[]>([...DEFAULT_TBS]);
  readonly addTbChoice = signal<TiebreakerCriterion | ''>('');

  readonly participantSearch = signal<string>('');
  readonly selectedParKeys = signal<Set<number>>(new Set());
  readonly seedMap = signal<Record<number, number | null>>({});

  readonly linkDirection = signal<'INCOMING' | 'OUTGOING'>('INCOMING');
  readonly linkOtherStageKey = signal<number | null>(null);
  readonly linkTypeChoice = signal<StageLinkType>('QUALIFIERS');
  readonly draftLinks = signal<PendingLinkDraft[]>([]);
  private nextDraftId = 1;

  readonly selectedFormat = signal<StageFormat>('ROUND_ROBIN');
  readonly stageNameVal = signal<string>('');

  readonly modalTitle = computed(() =>
    this.mode() === 'edit' ? 'Editar fase' : 'Crear fase personalizada',
  );

  readonly otherRootStages = computed(() => {
    const editingKey = this.editingStage()?.tournamentStageKey ?? null;
    return this.existingStages().filter(
      (s) => s.parentStageKey == null && s.tournamentStageKey !== editingKey,
    );
  });

  readonly availableTiebreakersToAdd = computed(() => {
    const active = new Set(this.tiebreakers());
    return this.allTiebreakers.filter((tb) => !active.has(tb));
  });

  readonly filteredParticipations = computed(() => {
    const q = this.participantSearch().trim().toLowerCase();
    const list = this.participations();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.players.some((pl) => (pl.docNumber ?? '').toLowerCase().includes(q)),
    );
  });

  readonly draftLinkCheck = computed(() => {
    const other = this.linkOtherStageKey();
    if (other == null) return { ok: false, reason: null as string | null, preview: '' };
    const editingKey = this.createdStageKey() ?? this.editingStage()?.tournamentStageKey ?? -1;
    const otherStage = this.otherRootStages().find((s) => s.tournamentStageKey === other);
    const otherName = otherStage?.stageName ?? `Fase #${other}`;
    const thisName = this.stageNameVal().trim() || this.basicForm.controls.stageName.value.trim() || 'Esta fase';
    const src = this.linkDirection() === 'INCOMING' ? other : editingKey;
    const dst = this.linkDirection() === 'INCOMING' ? editingKey : other;
    const srcName = this.linkDirection() === 'INCOMING' ? otherName : thisName;
    const dstName = this.linkDirection() === 'INCOMING' ? thisName : otherName;

    const allEdges = [
      ...this.existingLinks().map((l) => ({
        sourceStageKey: l.sourceStageKey,
        targetStageKey: l.targetStageKey,
      })),
      ...this.draftLinks().map((d) => ({
        sourceStageKey: d.direction === 'INCOMING' ? d.otherStageKey : editingKey,
        targetStageKey: d.direction === 'INCOMING' ? editingKey : d.otherStageKey,
      })),
    ];

    if (wouldDuplicateLink(allEdges, src, dst)) {
      return { ok: false, reason: 'Esta conexión ya existe en la lista o en el mapa.', preview: '' };
    }
    if (wouldCreateCycle(allEdges, src, dst)) {
      return {
        ok: false,
        reason: `No permitido: conectar "${srcName}" → "${dstName}" crearía un ciclo en el mapa de fases.`,
        preview: '',
      };
    }
    return {
      ok: true,
      reason: null,
      preview: describeLinkNaturalLanguage(srcName, dstName, this.linkTypeChoice()),
    };
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      untracked(() => this.resetFromInputs());
    });
  }

  private resetFromInputs(): void {
    this.step.set(1);
    this.busy.set(false);
    this.errorMessage.set(null);
    this.partialWarning.set(null);
    this.createdStageKey.set(null);
    this.participantsDone.set(false);
    this.pendingLinks.set([]);
    this.draftLinks.set([]);
    this.participantSearch.set('');
    this.linkOtherStageKey.set(null);
    this.linkDirection.set('INCOMING');
    this.linkTypeChoice.set('QUALIFIERS');

    const editing = this.mode() === 'edit' ? this.editingStage() : null;
    if (editing) {
      const cfg = editing.stageConfig ?? {};
      this.basicForm.reset({
        stageName: editing.stageName,
        format: editing.format,
        controlMode: editing.controlMode,
      });
      this.selectedFormat.set(editing.format);
      this.stageNameVal.set(editing.stageName);
      this.rulesForm.reset({
        groupCount: cfg.groupCount ?? 2,
        roundsPerPair: cfg.roundsPerPair ?? 1,
        advanceCount: cfg.advanceCount ?? 2,
        bestRunnersUpCount: cfg.bestRunnersUpCount ?? 0,
        pointsWin: cfg.pointsWin ?? 3,
        pointsLoss: cfg.pointsLoss ?? 1,
        pointsWalkoverWin: cfg.pointsWalkoverWin ?? 3,
        pointsWalkoverLoss: cfg.pointsWalkoverLoss ?? 0,
        hasThirdPlaceMatch: Boolean(cfg.hasThirdPlaceMatch),
        includeConsolation: Boolean(cfg.includeConsolation),
        doublesSeedingMode: cfg.doublesSeedingMode ?? 'AVG',
      });
      this.tiebreakers.set(cfg.tiebreakers?.length ? [...cfg.tiebreakers] : [...DEFAULT_TBS]);
      this.selectedParKeys.set(new Set());
      this.seedMap.set({});
    } else {
      this.basicForm.reset({
        stageName: '',
        format: 'ROUND_ROBIN',
        controlMode: 'SEMI_MANUAL',
      });
      this.selectedFormat.set('ROUND_ROBIN');
      this.stageNameVal.set('');
      this.rulesForm.reset({
        groupCount: 2,
        roundsPerPair: 1,
        advanceCount: 2,
        bestRunnersUpCount: 0,
        pointsWin: 3,
        pointsLoss: 1,
        pointsWalkoverWin: 3,
        pointsWalkoverLoss: 0,
        hasThirdPlaceMatch: false,
        includeConsolation: false,
        doublesSeedingMode: 'AVG',
      });
      this.tiebreakers.set([...DEFAULT_TBS]);
      this.selectedParKeys.set(new Set());
      this.seedMap.set({});
    }
  }

  onStageNameInput(): void {
    this.stageNameVal.set(this.basicForm.controls.stageName.value);
  }

  selectFormat(format: StageFormat): void {
    this.basicForm.controls.format.setValue(format);
    this.selectedFormat.set(format);
  }

  selectControlMode(mode: StageControlMode): void {
    this.basicForm.controls.controlMode.setValue(mode);
  }

  moveTiebreaker(index: number, delta: -1 | 1): void {
    const list = [...this.tiebreakers()];
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    [list[index], list[nextIdx]] = [list[nextIdx], list[index]];
    this.tiebreakers.set(list);
  }

  removeTiebreaker(index: number): void {
    if (this.tiebreakers().length <= 1) return;
    this.tiebreakers.update((list) => list.filter((_, i) => i !== index));
  }

  addTiebreaker(): void {
    const choice = this.addTbChoice();
    if (!choice) return;
    this.tiebreakers.update((list) => [...list, choice]);
    this.addTbChoice.set('');
  }

  toggleParticipant(parKey: number): void {
    this.selectedParKeys.update((prev) => {
      const next = new Set(prev);
      if (next.has(parKey)) next.delete(parKey);
      else next.add(parKey);
      return next;
    });
  }

  selectAllParticipants(): void {
    this.selectedParKeys.set(new Set(this.participations().map((p) => p.partKey)));
  }

  clearParticipants(): void {
    this.selectedParKeys.set(new Set());
  }

  setSeed(parKey: number, raw: string | number | null): void {
    const parsed = raw === '' || raw == null ? null : Math.max(1, Number(raw) || 1);
    this.seedMap.update((m) => ({ ...m, [parKey]: parsed }));
  }

  addDraftLink(): void {
    const check = this.draftLinkCheck();
    const other = this.linkOtherStageKey();
    if (!check.ok || other == null) return;
    this.draftLinks.update((list) => [
      ...list,
      {
        id: this.nextDraftId++,
        direction: this.linkDirection(),
        otherStageKey: other,
        linkType: this.linkTypeChoice(),
      },
    ]);
    this.linkOtherStageKey.set(null);
  }

  removeDraftLink(id: number): void {
    this.draftLinks.update((list) => list.filter((d) => d.id !== id));
  }

  describeDraft(d: PendingLinkDraft): string {
    const otherName =
      this.otherRootStages().find((s) => s.tournamentStageKey === d.otherStageKey)?.stageName ??
      `Fase #${d.otherStageKey}`;
    const thisName = this.stageNameVal().trim() || this.basicForm.controls.stageName.value.trim() || 'Esta fase';
    return d.direction === 'INCOMING'
      ? describeLinkNaturalLanguage(otherName, thisName, d.linkType)
      : describeLinkNaturalLanguage(thisName, otherName, d.linkType);
  }

  private validateStep2(): boolean {
    const fmt = this.basicForm.controls.format.value;
    if (fmt === 'ROUND_ROBIN' || fmt === 'SWISS') {
      const { groupCount, roundsPerPair, advanceCount, bestRunnersUpCount, pointsWin, pointsLoss, pointsWalkoverWin, pointsWalkoverLoss } = this.rulesForm.controls;
      if (fmt === 'ROUND_ROBIN' && (groupCount.invalid || roundsPerPair.invalid || advanceCount.invalid || bestRunnersUpCount.invalid)) {
        this.errorMessage.set('Revisa los parámetros numéricos de grupos (enteros válidos; vueltas 1 o 2).');
        return false;
      }
      if (pointsWin.invalid || pointsLoss.invalid || pointsWalkoverWin.invalid || pointsWalkoverLoss.invalid) {
        this.errorMessage.set('Los puntos deben ser números válidos mayores o iguales a 0.');
        return false;
      }
    }
    return true;
  }

  goToStep(target: 1 | 2 | 3 | 4): void {
    if (target > 1 && !this.validateStep1()) return;
    if (target > 2 && !this.validateStep2()) return;
    this.errorMessage.set(null);
    this.step.set(target);
  }

  nextStep(): void {
    const current = this.step();
    if (current === 1 && !this.validateStep1()) return;
    if (current === 2 && !this.validateStep2()) return;
    this.errorMessage.set(null);
    if (current < 4) this.step.set((current + 1) as 2 | 3 | 4);
  }

  prevStep(): void {
    const current = this.step();
    this.errorMessage.set(null);
    if (current > 1) this.step.set((current - 1) as 1 | 2 | 3);
  }

  private validateStep1(): boolean {
    const name = this.basicForm.controls.stageName.value.trim();
    if (!name || name.length > 100) {
      this.errorMessage.set('Ingresa un nombre válido para la fase (1 a 100 caracteres).');
      return false;
    }
    return true;
  }

  private buildStageConfig(): StageConfig {
    const fmt = this.basicForm.controls.format.value;
    const r = this.rulesForm.getRawValue();
    if (fmt === 'ROUND_ROBIN') {
      return {
        groupCount: r.groupCount,
        roundsPerPair: r.roundsPerPair,
        advanceCount: r.advanceCount,
        bestRunnersUpCount: r.bestRunnersUpCount,
        pointsWin: r.pointsWin,
        pointsLoss: r.pointsLoss,
        pointsWalkoverWin: r.pointsWalkoverWin,
        pointsWalkoverLoss: r.pointsWalkoverLoss,
        tiebreakers: [...this.tiebreakers()],
      };
    }
    if (fmt === 'SINGLE_ELIMINATION') {
      return {
        hasThirdPlaceMatch: r.hasThirdPlaceMatch,
        doublesSeedingMode: r.doublesSeedingMode,
      };
    }
    if (fmt === 'DOUBLE_ELIMINATION') {
      return {
        includeConsolation: r.includeConsolation,
        doublesSeedingMode: r.doublesSeedingMode,
      };
    }
    if (fmt === 'SWISS') {
      return {
        pointsWin: r.pointsWin,
        pointsLoss: r.pointsLoss,
        pointsWalkoverWin: r.pointsWalkoverWin,
        pointsWalkoverLoss: r.pointsWalkoverLoss,
        tiebreakers: [...this.tiebreakers()],
      };
    }
    return {};
  }

  async submit(): Promise<void> {
    if (!this.validateStep1()) {
      this.step.set(1);
      return;
    }
    if (!this.validateStep2()) {
      this.step.set(2);
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);

    const basic = this.basicForm.getRawValue();
    const stageConfig = this.buildStageConfig();
    const editing = this.mode() === 'edit' ? this.editingStage() : null;

    let stageKey = this.createdStageKey() ?? editing?.tournamentStageKey ?? null;

    try {
      if (stageKey == null) {
        const created = await firstValueFrom(
          this.tournamentsService.createStage(this.tourKey(), {
            stageName: basic.stageName.trim(),
            format: basic.format,
            controlMode: basic.controlMode,
            stageOrder: this.nextOrder(),
            stageConfig,
          }),
        );
        stageKey = created.tournamentStageKey;
        this.createdStageKey.set(stageKey);
        this.pendingLinks.set([...this.draftLinks()]);
      } else if (editing && !this.partialWarning()) {
        await firstValueFrom(
          this.tournamentsService.updateStage(this.tourKey(), stageKey, {
            stageName: basic.stageName.trim(),
            format: basic.format,
            controlMode: basic.controlMode,
            stageConfig: { ...(editing.stageConfig ?? {}), ...stageConfig },
          }),
        );
        this.pendingLinks.set([...this.draftLinks()]);
      }
    } catch (err: any) {
      this.busy.set(false);
      this.errorMessage.set(err?.error?.message || 'No se pudo guardar la fase.');
      return;
    }

    // Step 3: Assign participants if any selected and not yet committed
    const chosenParKeys = [...this.selectedParKeys()];
    if (chosenParKeys.length > 0 && !this.participantsDone()) {
      try {
        await firstValueFrom(
          this.tournamentsService.assignParticipants(
            this.tourKey(),
            stageKey,
            chosenParKeys.map((pk) => ({
              participationKey: pk,
              seedNumber: this.seedMap()[pk] ?? null,
              entryType: 'MANUAL' as const,
            })),
          ),
        );
        this.participantsDone.set(true);
      } catch (err: any) {
        this.busy.set(false);
        this.partialWarning.set(
          `La fase "${basic.stageName.trim()}" fue guardada, pero falló la asignación de inscritos: ${err?.error?.message || 'error inesperado'}. Puedes reintentar sin duplicar la fase.`,
        );
        return;
      }
    }

    // Step 4: Create queued DAG links (one by one so partial failures keep only failed links)
    const linksToProcess = this.pendingLinks();
    const remaining: PendingLinkDraft[] = [];
    let lastLinkError: string | null = null;

    for (const draft of linksToProcess) {
      const sourceStageKey = draft.direction === 'INCOMING' ? draft.otherStageKey : stageKey;
      const targetStageKey = draft.direction === 'INCOMING' ? stageKey : draft.otherStageKey;
      try {
        await firstValueFrom(
          this.tournamentsService.createLink(this.tourKey(), {
            sourceStageKey,
            targetStageKey,
            linkType: draft.linkType,
          }),
        );
      } catch (err: any) {
        remaining.push(draft);
        lastLinkError = err?.error?.message || 'No se pudo crear la conexión DAG.';
      }
    }

    this.busy.set(false);
    this.pendingLinks.set(remaining);

    if (remaining.length > 0) {
      this.partialWarning.set(
        `La fase "${basic.stageName.trim()}" ya fue creada, pero ${remaining.length} enlace(s) fallaron: ${lastLinkError}. Reintenta solo los enlaces pendientes o cierra para revisar el mapa.`,
      );
      return;
    }

    this.partialWarning.set(null);
    this.toastService.success(
      this.mode() === 'edit' ? 'Fase actualizada correctamente.' : 'Fase creada correctamente.',
    );
    this.saved.emit();
    this.closed.emit();
  }

  closeAndRefreshIfCreated(): void {
    if (this.createdStageKey() != null) {
      this.saved.emit();
    }
    this.closed.emit();
  }
}
