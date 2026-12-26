import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ClubService } from '../../../../shared/services/club.service';
import { PlacesService } from '../../../../shared/services/place.service';
import { TennisCategoriesService } from '../../../../shared/services/tennis-category.service';
import { CatalogCreateModal } from './catalog-create-modal';

describe('CatalogCreateModal (SPEC-031)', () => {
  let fixture: ComponentFixture<CatalogCreateModal>;
  const clubServiceMock = {
    create: vi.fn().mockReturnValue(of({ clubKey: 12, clubName: 'Nuevo Club', Place_placeKey: 3 })),
  };
  const placesMock = {
    getOptionsByParent: vi.fn().mockReturnValue(of([{ label: 'Caracas', value: 3 }])),
  };
  const catMock = {
    createRanking: vi.fn().mockReturnValue(of({ rankingKey: 4, name: 'ATP Local' })),
    createCategory: vi.fn().mockReturnValue(
      of({ catKey: 22, categoryName: '4ta', ranking_rankingKey: 4 }),
    ),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [CatalogCreateModal],
      providers: [
        { provide: ClubService, useValue: clubServiceMock },
        { provide: PlacesService, useValue: placesMock },
        { provide: TennisCategoriesService, useValue: catMock },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CatalogCreateModal);
  });

  it('creates ranking and emits created event', () => {
    const spy = vi.fn();
    fixture.componentInstance.created.subscribe(spy);
    fixture.componentRef.setInput('context', { mode: 'ranking', targetIndex: 1 });
    fixture.detectChanges();

    fixture.componentInstance.rankingForm.setValue({ name: 'ATP Local' });
    fixture.componentInstance.submit();

    expect(catMock.createRanking).toHaveBeenCalledWith({ name: 'ATP Local' });
    expect(spy).toHaveBeenCalledWith({
      mode: 'ranking',
      targetIndex: 1,
      item: { rankingKey: 4, name: 'ATP Local' },
    });
  });

  it('preselects rankingKey in category mode and emits created category', () => {
    const spy = vi.fn();
    fixture.componentInstance.created.subscribe(spy);
    fixture.componentRef.setInput('rankingOptions', [{ label: 'ATP Local', value: 4 }]);
    fixture.componentRef.setInput('context', {
      mode: 'category',
      targetIndex: 0,
      preselectedRankingKey: 4,
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.categoryForm.controls.ranking_rankingKey.value).toBe(4);
    fixture.componentInstance.categoryForm.patchValue({ categoryName: '4ta' });
    fixture.componentInstance.submit();

    expect(catMock.createCategory).toHaveBeenCalledWith({
      ranking_rankingKey: 4,
      categoryName: '4ta',
      type: null,
      description: null,
    });
    expect(spy).toHaveBeenCalled();
  });
});
