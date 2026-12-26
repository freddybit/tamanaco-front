import { Component, HostListener, input, output } from '@angular/core';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';

@Component({
  selector: 'app-finance-modal',
  imports: [AppIcon],
  templateUrl: './finance-modal.html',
  styleUrl: './finance-modal.css',
})
export class FinanceModal {
  readonly open = input.required<boolean>();
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closed.emit();
    }
  }

  close(): void {
    this.closed.emit();
  }
}
