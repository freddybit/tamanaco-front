import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_BRAND_LOGO_WEBP, ImgFallbackDirective } from './img-fallback.directive';

@Component({
  standalone: true,
  imports: [ImgFallbackDirective],
  template: `
    <img id="default-img" src="https://invalid.example.com/a.webp" appImgFallback alt="Default" />
    <img
      id="custom-img"
      src="https://invalid.example.com/b.webp"
      appImgFallback="/images/custom.webp"
      alt="Custom"
    />
    <img id="hide-img" src="https://invalid.example.com/c.webp" appImgFallback="hide" alt="Hide" />
  `,
})
class TestHostComponent {}

describe('ImgFallbackDirective', () => {
  it('replaces broken image with default WebP logo once and prevents error loops', async () => {
    await TestBed.configureTestingModule({ imports: [TestHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('#default-img') as HTMLImageElement;
    img.dispatchEvent(new Event('error'));
    expect(img.getAttribute('src')).toBe(DEFAULT_BRAND_LOGO_WEBP);
    expect(img.dataset['fallbackApplied']).toBe('1');

    img.setAttribute('src', 'https://other.example.com/still-broken.webp');
    img.dispatchEvent(new Event('error'));
    expect(img.getAttribute('src')).toBe('https://other.example.com/still-broken.webp');
  });

  it('replaces broken image with custom fallback URL', async () => {
    await TestBed.configureTestingModule({ imports: [TestHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('#custom-img') as HTMLImageElement;
    img.dispatchEvent(new Event('error'));
    expect(img.getAttribute('src')).toBe('/images/custom.webp');
    expect(img.hidden).toBe(false);
  });

  it('hides broken image when mode is "hide"', async () => {
    await TestBed.configureTestingModule({ imports: [TestHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('#hide-img') as HTMLImageElement;
    const originalSrc = img.getAttribute('src');
    img.dispatchEvent(new Event('error'));
    expect(img.hidden).toBe(true);
    expect(img.getAttribute('src')).toBe(originalSrc);
  });
});
