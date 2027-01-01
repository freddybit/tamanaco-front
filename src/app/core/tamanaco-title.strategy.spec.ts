import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import type { RouterStateSnapshot } from '@angular/router';
import { APP_TITLE_SUFFIX, TamanacoTitleStrategy } from './tamanaco-title.strategy';

describe('TamanacoTitleStrategy (SPEC-038)', () => {
  let strategy: TamanacoTitleStrategy;
  let titleService: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [TamanacoTitleStrategy, Title] });
    strategy = TestBed.inject(TamanacoTitleStrategy);
    titleService = TestBed.inject(Title);
  });

  it('appends institutional suffix when route defines a title', () => {
    vi.spyOn(strategy, 'buildTitle').mockReturnValue('Torneos');
    strategy.updateTitle({} as RouterStateSnapshot);
    expect(titleService.getTitle()).toBe(`Torneos · ${APP_TITLE_SUFFIX}`);
  });

  it('falls back to institutional name when route has no title', () => {
    vi.spyOn(strategy, 'buildTitle').mockReturnValue(undefined);
    strategy.updateTitle({} as RouterStateSnapshot);
    expect(titleService.getTitle()).toBe(APP_TITLE_SUFFIX);
  });
});
