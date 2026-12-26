import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppIcon } from '../../atoms/app-icon/app-icon';
import { IconName } from '../../atoms/app-icon/icon-registry';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [AppIcon, RouterLink],
  templateUrl: './empty-state.html',
  styleUrl: './empty-state.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyState {
  readonly icon = input<IconName>('info');
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly actionLabel = input<string | null>(null);
  readonly actionLink = input<string | readonly unknown[] | null>(null);
  readonly actionIcon = input<IconName | null>(null);
  readonly compact = input<boolean>(false);

  readonly action = output<void>();
}
