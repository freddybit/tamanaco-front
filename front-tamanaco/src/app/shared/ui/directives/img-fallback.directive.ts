import { Directive, input } from '@angular/core';

export const DEFAULT_BRAND_LOGO_WEBP = '/images/logos/tamanaco-logo.webp';

@Directive({
  selector: 'img[appImgFallback]',
  standalone: true,
  host: {
    '(error)': 'onError($event)',
  },
})
export class ImgFallbackDirective {
  readonly appImgFallback = input<string>('');

  onError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (!img || img.dataset['fallbackApplied'] === '1') return;
    img.dataset['fallbackApplied'] = '1';

    const mode = this.appImgFallback().trim();
    if (mode === 'hide') {
      img.hidden = true;
      return;
    }
    img.src = mode || DEFAULT_BRAND_LOGO_WEBP;
  }
}
