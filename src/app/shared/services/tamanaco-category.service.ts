import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TamanacoCategoryItem } from '../models/tamanaco-category.model';
import { SelectOption } from '../ui/molecules/select-field/select-field';

@Injectable({
  providedIn: 'root',
})
export class TamanacoCategoriesService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiUrl}/tamanaco-categories`;

  findAll(): Observable<TamanacoCategoryItem[]> {
    return this.http.get<TamanacoCategoryItem[]>(this.endpoint).pipe(
      map((categories) =>
        [...categories].sort(
          (a, b) => a.weight - b.weight || a.tamanacoCategoryKey - b.tamanacoCategoryKey,
        ),
      ),
    );
  }

  getOptions(): Observable<SelectOption[]> {
    return this.findAll().pipe(
      map((categories) =>
        categories.map((c) => ({
          label: c.name,
          value: c.tamanacoCategoryKey,
        })),
      ),
    );
  }
}
