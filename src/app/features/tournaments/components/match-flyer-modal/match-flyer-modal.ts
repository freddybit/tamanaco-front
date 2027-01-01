import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type {
  MatchNode,
  TournamentDetail,
  TournamentGraph,
} from '../../models/tournament.model';
import {
  buildMatchFlyerData,
  buildMatchFlyerFilename,
  downloadPngBlob,
  formatScheduledDate,
  type MatchFlyerData,
  renderMatchFlyerToPngBlob,
} from '../../utils/match-flyer-renderer.util';
import { getContrastTextColor } from '../../utils/tournament-theme.util';

@Component({
  selector: 'app-match-flyer-modal',
  imports: [FormsModule, FinanceModal, ImgFallbackDirective, AppIcon],
  templateUrl: './match-flyer-modal.html',
  styleUrl: './match-flyer-modal.css',
})
export class MatchFlyerModal {
  private readonly toastService = inject(ToastService);
  private readonly storageUploadService = inject(StorageUploadService);

  readonly open = input.required<boolean>();
  readonly match = input<MatchNode | null>(null);
  readonly tournament = input<TournamentDetail | null>(null);
  readonly graph = input<TournamentGraph>({ stages: [], links: [] });
  readonly closed = output<void>();

  readonly customSchedule = signal<string>('');
  readonly customCourt = signal<string>('');
  readonly downloading = signal<boolean>(false);
  readonly imgFailedMap = signal<Record<string, boolean>>({});

  readonly flyerData = computed<MatchFlyerData | null>(() => {
    const m = this.match();
    const t = this.tournament();
    if (!m || !t) return null;
    return buildMatchFlyerData(m, t, this.graph(), {
      scheduleText: this.customSchedule(),
      courtText: this.customCourt(),
    });
  });

  readonly flyerFilename = computed<string>(() => {
    const f = this.flyerData();
    if (!f) return 'Flyer_Partido.png';
    return buildMatchFlyerFilename(f.slot1.label, f.slot2.label);
  });

  readonly flyerThemeVars = computed<Record<string, string>>(() => {
    const f = this.flyerData();
    const p = f?.primaryColor ?? '#041162';
    const s = f?.secondaryColor ?? '#0EA5E9';
    const t = f?.tertiaryColor ?? '#FACC15';
    return {
      '--t-primary': p,
      '--t-secondary': s,
      '--t-tertiary': t,
      '--t-base-dark': '#0B132B',
      '--t-primary-ink': getContrastTextColor(p),
      '--t-tertiary-ink': getContrastTextColor(t),
    };
  });

  constructor() {
    effect(() => {
      const m = this.match();
      const isOpen = this.open();
      if (!isOpen || !m) return;
      untracked(() => {
        this.customSchedule.set(formatScheduledDate(m.scheduledAt));
        this.customCourt.set(m.pitchName ?? '');
        this.imgFailedMap.set({});
      });
    });
  }

  markImageFailed(url: string | null | undefined): void {
    if (!url) return;
    this.imgFailedMap.update((map) => ({ ...map, [url]: true }));
  }

  canShowImage(url: string | null | undefined): boolean {
    if (!url) return false;
    return !this.imgFailedMap()[url];
  }

  async downloadPng(): Promise<void> {
    const data = this.flyerData();
    if (!data || this.downloading()) return;
    this.downloading.set(true);
    try {
      const { blob, hadImageFallback } = await renderMatchFlyerToPngBlob(
        data,
        async (url) => {
          const key = this.storageUploadService.extractManagedObjectKey(url);
          if (!key) return null;
          return firstValueFrom(this.storageUploadService.getMediaBlob(key)).catch(
            () => null,
          );
        },
      );
      downloadPngBlob(blob, this.flyerFilename());
      if (hadImageFallback) {
        this.toastService.info(
          'Flyer descargado. Una foto externa no permitió CORS y se reemplazó por avatar deportivo.',
        );
      } else {
        this.toastService.success('Flyer PNG (1080×1920) descargado.');
      }
    } catch {
      this.toastService.error('No se pudo generar el flyer PNG.');
    } finally {
      this.downloading.set(false);
    }
  }
}
