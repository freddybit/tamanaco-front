import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type { TournamentSummaryResponse } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { downloadPngBlob } from '../../utils/match-flyer-renderer.util';
import {
  buildTournamentSummaryFilename,
  renderTournamentSummaryToPngBlob,
} from '../../utils/tournament-summary-renderer.util';
import { getContrastTextColor } from '../../utils/tournament-theme.util';

@Component({
  selector: 'app-tournament-summary-modal',
  imports: [FinanceModal, AppIcon, AppSkeleton, ErrorState],
  templateUrl: './tournament-summary-modal.html',
  styleUrl: './tournament-summary-modal.css',
})
export class TournamentSummaryModal {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly storageUploadService = inject(StorageUploadService);
  private readonly toastService = inject(ToastService);

  readonly open = input.required<boolean>();
  readonly tourKey = input.required<number>();
  readonly closed = output<void>();

  readonly summary = signal<TournamentSummaryResponse | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly downloading = signal<boolean>(false);

  readonly themeVars = computed<Record<string, string>>(() => {
    const t = this.summary()?.tournament;
    const p = t?.primaryColor ?? '#041162';
    const s = t?.secondaryColor ?? '#0EA5E9';
    const ter = t?.tertiaryColor ?? '#FACC15';
    return {
      '--ts-p': p,
      '--ts-s': s,
      '--ts-t': ter,
      '--ts-t-ink': getContrastTextColor(ter),
    };
  });

  readonly filename = computed(() =>
    buildTournamentSummaryFilename(this.summary()?.tournament.tourName ?? 'Torneo'),
  );

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const key = this.tourKey();
      if (!isOpen || !Number.isInteger(key) || key <= 0) return;
      untracked(() => this.loadSummary(key));
    });
  }

  loadSummary(key = this.tourKey()): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.getTournamentSummary(key).subscribe({
      next: (data) => {
        this.summary.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo generar el resumen del torneo.',
        );
      },
    });
  }

  async downloadPng(): Promise<void> {
    const data = this.summary();
    if (!data || this.downloading()) return;
    this.downloading.set(true);
    try {
      const { blob, hadImageFallback } = await renderTournamentSummaryToPngBlob(
        data,
        async (url) => {
          const key = this.storageUploadService.extractManagedObjectKey(url);
          if (!key) return null;
          return firstValueFrom(this.storageUploadService.getMediaBlob(key)).catch(
            () => null,
          );
        },
      );
      downloadPngBlob(blob, this.filename());
      if (hadImageFallback) {
        this.toastService.info(
          'Resumen descargado. Una foto externa no permitió CORS y se reemplazó por avatar.',
        );
      } else {
        this.toastService.success('Resumen PNG (1080×1920) descargado.');
      }
    } catch {
      this.toastService.error('No se pudo generar la imagen de resumen PNG.');
    } finally {
      this.downloading.set(false);
    }
  }
}
