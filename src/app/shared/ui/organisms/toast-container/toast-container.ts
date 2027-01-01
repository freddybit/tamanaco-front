import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastKind, ToastService } from '../../../services/toast.service';
import { AppIcon } from '../../atoms/app-icon/app-icon';
import { IconName } from '../../atoms/app-icon/icon-registry';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [AppIcon],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastContainer {
  readonly toastService = inject(ToastService);

  iconFor(kind: ToastKind): IconName {
    switch (kind) {
      case 'success':
        return 'check-circle';
      case 'error':
        return 'x-circle';
      case 'warning':
        return 'alert-triangle';
      default:
        return 'info';
    }
  }
}
