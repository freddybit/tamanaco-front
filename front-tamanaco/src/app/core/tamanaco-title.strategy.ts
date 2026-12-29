import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const APP_TITLE_SUFFIX = 'Tamanaco Asociación Deportiva';

@Injectable({ providedIn: 'root' })
export class TamanacoTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(routerState: RouterStateSnapshot): void {
    const routeTitle = this.buildTitle(routerState)?.trim();
    this.title.setTitle(
      routeTitle ? `${routeTitle} · ${APP_TITLE_SUFFIX}` : APP_TITLE_SUFFIX,
    );
  }
}
