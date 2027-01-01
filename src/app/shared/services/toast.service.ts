import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  title?: string;
}

const MAX_TOASTS = 4;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;

  private readonly _toasts = signal<ToastItem[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(kind: ToastKind, message: string, durationMs?: number, title?: string): number {
    const trimmed = message.trim();
    if (!trimmed) {
      return -1;
    }

    const id = this.nextId++;
    const item: ToastItem = { id, kind, message: trimmed, title };

    this._toasts.update((list) => {
      const next = [...list, item];
      if (next.length > MAX_TOASTS) {
        const overflow = next.splice(0, next.length - MAX_TOASTS);
        for (const removed of overflow) {
          this.clearTimer(removed.id);
        }
      }
      return next;
    });

    const timeout = durationMs ?? (kind === 'error' ? 6500 : 4500);
    if (timeout > 0 && isPlatformBrowser(this.platformId)) {
      const timer = setTimeout(() => this.dismiss(id), timeout);
      this.timers.set(id, timer);
    }

    return id;
  }

  success(message: string, title?: string, durationMs?: number): number {
    return this.show('success', message, durationMs, title);
  }

  error(message: string, title?: string, durationMs?: number): number {
    return this.show('error', message, durationMs, title);
  }

  warning(message: string, title?: string, durationMs?: number): number {
    return this.show('warning', message, durationMs, title);
  }

  info(message: string, title?: string, durationMs?: number): number {
    return this.show('info', message, durationMs, title);
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this._toasts.update((list) => list.filter((item) => item.id !== id));
  }

  clear(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this._toasts.set([]);
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}
