import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type SkeletonVariant = 'kpi' | 'table' | 'cards' | 'detail' | 'form';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  templateUrl: './app-skeleton.html',
  styleUrl: './app-skeleton.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppSkeleton {
  readonly variant = input<SkeletonVariant>('table');
  readonly rows = input<number>(5);
  readonly columns = input<number>(5);
  readonly count = input<number>(3);

  readonly rowItems = computed(() => Array.from({ length: Math.max(1, this.rows()) }, (_, i) => i));
  readonly colItems = computed(() =>
    Array.from({ length: Math.max(1, this.columns()) }, (_, i) => i),
  );
  readonly cardItems = computed(() =>
    Array.from({ length: Math.max(1, this.count()) }, (_, i) => i),
  );
}
