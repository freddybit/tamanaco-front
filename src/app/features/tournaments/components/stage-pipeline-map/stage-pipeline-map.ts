import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import type {
  ParticipationDetail,
  StageControlMode,
  StageLinkType,
  TournamentGraph,
  TournamentModality,
  TournamentStageNode,
  TournamentTemplateType,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  describeLinkNaturalLanguage,
  wouldCreateCycle,
  wouldDuplicateLink,
} from '../../utils/dag-cycle.util';
import {
  CONTROL_MODE_LABELS,
  CONTROL_MODE_SHORT_HELP,
  LINK_TYPE_LABELS,
  STAGE_FORMAT_LABELS,
  STAGE_STATUS_LABELS,
  TEMPLATE_OPTIONS,
} from '../../utils/tournament-labels.util';
import { StageWizardModal } from '../stage-wizard-modal/stage-wizard-modal';

interface DagNodePos {
  stage: TournamentStageNode;
  x: number;
  y: number;
}

@Component({
  selector: 'app-stage-pipeline-map',
  imports: [ReactiveFormsModule, FinanceModal, StageWizardModal, AppIcon],
  templateUrl: './stage-pipeline-map.html',
  styleUrl: './stage-pipeline-map.css',
})
export class StagePipelineMap {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);

  readonly tourKey = input.required<number>();
  readonly modality = input<TournamentModality>('SINGLES');
  readonly graph = input.required<TournamentGraph>();
  readonly participations = input<ParticipationDetail[]>([]);
  readonly changed = output<void>();
  readonly openStageTab = output<TournamentStageNode>();

  readonly templates = TEMPLATE_OPTIONS;
  readonly formatLabels = STAGE_FORMAT_LABELS;
  readonly modeLabels = CONTROL_MODE_LABELS;
  readonly modeShortHelp = CONTROL_MODE_SHORT_HELP;
  readonly statusLabels = STAGE_STATUS_LABELS;
  readonly linkTypeLabels = LINK_TYPE_LABELS;

  readonly addParticipantLabel = computed(() =>
    this.modality() === 'DOUBLES' ? 'Agregar pareja' : 'Agregar jugador',
  );

  readonly templateModalOpen = signal(false);
  readonly wizardOpen = signal(false);
  readonly wizardMode = signal<'create' | 'edit'>('create');
  readonly editingStage = signal<TournamentStageNode | null>(null);
  readonly deletingStage = signal<TournamentStageNode | null>(null);
  readonly linkModalOpen = signal(false);
  readonly directEntryStage = signal<TournamentStageNode | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly busy = signal(false);

  readonly deleteStageImpact = computed(() => {
    const target = this.deletingStage();
    if (!target) {
      return { subStagesCount: 0, matchesCount: 0, playedMatchesCount: 0, linksCount: 0 };
    }
    const allStages = this.graph().stages;
    const idSet = new Set<number>([target.tournamentStageKey]);
    let added = true;
    while (added) {
      added = false;
      for (const s of allStages) {
        if (s.parentStageKey != null && idSet.has(s.parentStageKey) && !idSet.has(s.tournamentStageKey)) {
          idSet.add(s.tournamentStageKey);
          added = true;
        }
      }
    }
    const playedStatuses = new Set(['COMPLETED', 'WALKOVER', 'RETIRED']);
    let matchesCount = 0;
    let playedMatchesCount = 0;
    for (const s of allStages) {
      if (!idSet.has(s.tournamentStageKey)) continue;
      matchesCount += s.matches.length;
      playedMatchesCount += s.matches.filter((m) => playedStatuses.has(m.status)).length;
    }
    const linksCount = this.graph().links.filter(
      (l) => idSet.has(l.sourceStageKey) || idSet.has(l.targetStageKey),
    ).length;

    return {
      subStagesCount: Math.max(0, idSet.size - 1),
      matchesCount,
      playedMatchesCount,
      linksCount,
    };
  });

  readonly selectedTemplate = signal<TournamentTemplateType>('GROUPS_TO_KNOCKOUT');

  readonly templateForm = new FormGroup({
    controlMode: new FormControl<StageControlMode>('AUTO', { nonNullable: true }),
    groupCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    advanceCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    bestRunnersUpCount: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    hasThirdPlaceMatch: new FormControl<boolean>(true, { nonNullable: true }),
  });

  readonly linkSourceKey = signal<number | null>(null);
  readonly linkTargetKey = signal<number | null>(null);
  readonly linkTypeVal = signal<StageLinkType>('QUALIFIERS');

  readonly linkForm = new FormGroup({
    sourceStageKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    targetStageKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    linkType: new FormControl<StageLinkType>('QUALIFIERS', { nonNullable: true }),
  });

  readonly directForm = new FormGroup({
    participationKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    entryType: new FormControl<'RANKING_BYE' | 'WILDCARD' | 'MANUAL'>('RANKING_BYE', { nonNullable: true }),
    seedNumber: new FormControl<number | null>(null, [Validators.min(1)]),
  });

  readonly rootStages = computed(() =>
    this.graph()
      .stages.filter((s) => s.parentStageKey == null)
      .sort((a, b) => a.topologicalLevel - b.topologicalLevel || a.stageOrder - b.stageOrder),
  );

  readonly linkValidation = computed(() => {
    const src = this.linkSourceKey();
    const dst = this.linkTargetKey();
    if (!src || !dst) return { valid: false, error: null as string | null, preview: '' };
    const srcName = this.stageNameById(src);
    const dstName = this.stageNameById(dst);
    if (src === dst) {
      return { valid: false, error: 'Las fases origen y destino deben ser distintas.', preview: '' };
    }
    const edges = this.graph().links.map((l) => ({
      sourceStageKey: l.sourceStageKey,
      targetStageKey: l.targetStageKey,
    }));
    if (wouldDuplicateLink(edges, src, dst)) {
      return { valid: false, error: `Ya existe una conexión desde "${srcName}" hacia "${dstName}".`, preview: '' };
    }
    if (wouldCreateCycle(edges, src, dst)) {
      return {
        valid: false,
        error: `No permitido: conectar "${srcName}" → "${dstName}" crearía un ciclo en el mapa de fases.`,
        preview: '',
      };
    }
    return {
      valid: true,
      error: null,
      preview: describeLinkNaturalLanguage(srcName, dstName, this.linkTypeVal()),
    };
  });

  readonly dagLayout = computed(() => {
    const W = 324;
    const H = 216;
    const X_GAP = 72;
    const Y_GAP = 26;
    const PAD = 18;

    const byLevel = new Map<number, TournamentStageNode[]>();
    for (const s of this.rootStages()) {
      const list = byLevel.get(s.topologicalLevel) ?? [];
      list.push(s);
      byLevel.set(s.topologicalLevel, list);
    }

    const levels = [...byLevel.keys()].sort((a, b) => a - b);
    const nodes: DagNodePos[] = [];
    const posMap = new Map<number, DagNodePos>();
    let maxY = H + PAD * 2;

    levels.forEach((lvl, cIdx) => {
      const list = byLevel.get(lvl) ?? [];
      list.forEach((stage, rIdx) => {
        const pos: DagNodePos = {
          stage,
          x: PAD + cIdx * (W + X_GAP),
          y: PAD + rIdx * (H + Y_GAP),
        };
        nodes.push(pos);
        posMap.set(stage.tournamentStageKey, pos);
        maxY = Math.max(maxY, pos.y + H + PAD);
      });
    });

    const edges = this.graph()
      .links.map((l) => {
        const src = posMap.get(l.sourceStageKey);
        const dst = posMap.get(l.targetStageKey);
        if (!src || !dst) return null;
        const sx = src.x + W;
        const sy = src.y + H / 2;
        const ex = dst.x;
        const ey = dst.y + H / 2;
        const mx = (sx + ex) / 2;
        return {
          id: l.stageLinkKey,
          d: `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`,
          isLoser: l.linkType === 'LOSERS',
        };
      })
      .filter((e): e is { id: number; d: string; isLoser: boolean } => e !== null);

    return {
      nodes,
      edges,
      width: Math.max(320, PAD * 2 + levels.length * W + Math.max(0, levels.length - 1) * X_GAP),
      height: maxY,
      nodeW: W,
      nodeH: H,
    };
  });

  stageNameById(stageKey: number): string {
    return this.graph().stages.find((s) => s.tournamentStageKey === stageKey)?.stageName ?? `#${stageKey}`;
  }

  openCreateWizard(): void {
    this.wizardMode.set('create');
    this.editingStage.set(null);
    this.wizardOpen.set(true);
  }

  openEditWizard(stage: TournamentStageNode): void {
    this.wizardMode.set('edit');
    this.editingStage.set(stage);
    this.wizardOpen.set(true);
  }

  openLinkModal(): void {
    this.linkForm.reset({ sourceStageKey: null, targetStageKey: null, linkType: 'QUALIFIERS' });
    this.linkSourceKey.set(null);
    this.linkTargetKey.set(null);
    this.linkTypeVal.set('QUALIFIERS');
    this.linkModalOpen.set(true);
  }

  syncLinkSignals(): void {
    this.linkSourceKey.set(this.linkForm.controls.sourceStageKey.value);
    this.linkTargetKey.set(this.linkForm.controls.targetStageKey.value);
    this.linkTypeVal.set(this.linkForm.controls.linkType.value);
  }

  isTargetCycleBlocked(targetKey: number): boolean {
    const src = this.linkSourceKey();
    if (!src) return false;
    const edges = this.graph().links.map((l) => ({
      sourceStageKey: l.sourceStageKey,
      targetStageKey: l.targetStageKey,
    }));
    return src === targetKey || wouldCreateCycle(edges, src, targetKey) || wouldDuplicateLink(edges, src, targetKey);
  }

  applyTemplate(): void {
    if (this.templateForm.invalid) return;
    const v = this.templateForm.getRawValue();
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .applyTemplate(this.tourKey(), {
        template: this.selectedTemplate(),
        controlMode: v.controlMode,
        assignAllParticipants: true,
        stageConfig: {
          groupCount: v.groupCount,
          advanceCount: v.advanceCount,
          bestRunnersUpCount: v.bestRunnersUpCount,
          hasThirdPlaceMatch: v.hasThirdPlaceMatch,
        },
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.templateModalOpen.set(false);
          this.toastService.success('Plantilla aplicada correctamente.');
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo aplicar la plantilla.');
        },
      });
  }

  createLink(): void {
    this.syncLinkSignals();
    if (this.linkForm.invalid || !this.linkValidation().valid) return;
    const v = this.linkForm.getRawValue();
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .createLink(this.tourKey(), {
        sourceStageKey: v.sourceStageKey!,
        targetStageKey: v.targetStageKey!,
        linkType: v.linkType,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.linkModalOpen.set(false);
          this.toastService.success('Fases conectadas correctamente.');
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo enlazar las fases.');
        },
      });
  }

  deleteLink(linkKey: number): void {
    this.tournamentsService.deleteLink(this.tourKey(), linkKey).subscribe({
      next: () => {
        this.toastService.success('Enlace eliminado.');
        this.changed.emit();
      },
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo quitar el enlace.'),
    });
  }

  generate(stage: TournamentStageNode): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.generateStage(this.tourKey(), stage.tournamentStageKey, false).subscribe({
      next: () => {
        this.busy.set(false);
        this.toastService.success(`Partidos de "${stage.stageName}" generados.`);
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo generar la fase.');
      },
    });
  }

  confirm(stage: TournamentStageNode): void {
    this.tournamentsService.confirmStage(this.tourKey(), stage.tournamentStageKey).subscribe({
      next: () => this.changed.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo confirmar la fase.'),
    });
  }

  changeMode(stage: TournamentStageNode, event: Event): void {
    const mode = (event.target as HTMLSelectElement).value as StageControlMode;
    this.tournamentsService
      .updateStage(this.tourKey(), stage.tournamentStageKey, { controlMode: mode })
      .subscribe({
        next: () => this.changed.emit(),
        error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo cambiar el modo.'),
      });
  }

  requestDeleteStage(stage: TournamentStageNode): void {
    this.deletingStage.set(stage);
  }

  confirmDeleteStage(): void {
    const stage = this.deletingStage();
    if (!stage || this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.deleteStage(this.tourKey(), stage.tournamentStageKey).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.deletingStage.set(null);
        const detail =
          res?.deletedMatchesCount > 0
            ? ` (${res.deletedMatchesCount} partido(s) eliminado(s))`
            : '';
        this.toastService.success(`Fase "${stage.stageName}" eliminada${detail}.`);
        this.changed.emit();
      },
      error: (err) => {
        this.busy.set(false);
        this.deletingStage.set(null);
        this.errorMessage.set(err?.error?.message || 'No se pudo eliminar la fase.');
      },
    });
  }

  generateButtonLabel(stage: TournamentStageNode): string {
    return stage.format === 'ROUND_ROBIN' || stage.format === 'SWISS'
      ? 'Generar partidos'
      : 'Generar cuadro';
  }

  assignDirectParticipant(): void {
    const target = this.directEntryStage();
    if (!target || this.directForm.invalid) return;
    const v = this.directForm.getRawValue();
    if (!v.participationKey) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .assignParticipants(this.tourKey(), target.tournamentStageKey, [
        {
          participationKey: v.participationKey,
          seedNumber: v.seedNumber,
          entryType: v.entryType,
        },
      ])
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.directEntryStage.set(null);
          this.directForm.reset({ participationKey: null, entryType: 'RANKING_BYE', seedNumber: null });
          this.changed.emit();
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo asignar el participante.');
        },
      });
  }
}
