import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { AppIcon } from '../../atoms/app-icon/app-icon';

@Component({
  selector: 'app-error-state',
  standalone: true,
  imports: [AppIcon],
  templateUrl: './error-state.html',
  styleUrl: './error-state.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorState {
  readonly title = input<string>('No se pudo cargar la información');
  readonly message = input.required<string>();
  readonly retryLabel = input<string>('Reintentar');
  readonly showRetry = input<boolean>(true);
  readonly compact = input<boolean>(false);

  readonly retry = output<void>();
}
