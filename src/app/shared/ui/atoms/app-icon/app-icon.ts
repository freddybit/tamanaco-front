import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ICON_REGISTRY, IconName, IconPrimitive } from './icon-registry';

@Component({
  selector: 'app-icon',
  standalone: true,
  templateUrl: './app-icon.html',
  styleUrl: './app-icon.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppIcon {
  readonly name = input.required<IconName>();
  readonly size = input<number>(18);
  readonly strokeWidth = input<number>(2);
  readonly ariaLabel = input<string | null>(null);

  readonly primitives = computed<readonly IconPrimitive[]>(
    () => ICON_REGISTRY[this.name()] ?? [],
  );
}
