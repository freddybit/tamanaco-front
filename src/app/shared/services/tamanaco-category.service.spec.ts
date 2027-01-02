import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { TamanacoCategoryItem } from '../models/tamanaco-category.model';
import { TamanacoCategoriesService } from './tamanaco-category.service';

describe('TamanacoCategoriesService', () => {
  let service: TamanacoCategoriesService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TamanacoCategoriesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches GET /tamanaco-categories and sorts ascending by weight', () => {
    const unsorted: TamanacoCategoryItem[] = [
      { tamanacoCategoryKey: 3, name: '3ra', description: 'Intermedio', winRateToPromote: 65, weight: 30 },
      { tamanacoCategoryKey: 1, name: '1ra', description: 'Avanzado', winRateToPromote: 75, weight: 10 },
      { tamanacoCategoryKey: 2, name: '2da', description: null, winRateToPromote: 70, weight: 20 },
    ];

    let result: TamanacoCategoryItem[] = [];
    service.findAll().subscribe((items) => (result = items));

    const req = httpMock.expectOne(`${environment.apiUrl}/tamanaco-categories`);
    expect(req.request.method).toBe('GET');
    req.flush(unsorted);

    expect(result.map((c) => c.name)).toEqual(['1ra', '2da', '3ra']);
    expect(result.map((c) => c.weight)).toEqual([10, 20, 30]);
  });

  it('maps sorted categories to SelectOption array in getOptions()', () => {
    const unsorted: TamanacoCategoryItem[] = [
      { tamanacoCategoryKey: 5, name: '4ta', description: null, winRateToPromote: 60, weight: 40 },
      { tamanacoCategoryKey: 2, name: '2da', description: null, winRateToPromote: 70, weight: 20 },
    ];

    let options: Array<{ label: string; value: string | number }> = [];
    service.getOptions().subscribe((items) => (options = items));

    const req = httpMock.expectOne(`${environment.apiUrl}/tamanaco-categories`);
    expect(req.request.method).toBe('GET');
    req.flush(unsorted);

    expect(options).toEqual([
      { label: '2da', value: 2 },
      { label: '4ta', value: 5 },
    ]);
  });
});
