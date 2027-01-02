import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { HeadquartersItem, PitchItem } from '../models/venue.model';

export function formatPitchLabel(pitch: Pick<PitchItem, 'pitchNumber' | 'description'>): string {
  return pitch.description?.trim() || `Cancha ${pitch.pitchNumber}`;
}

export function formatPitchVenueLabel(pitch?: PitchItem | null): string | null {
  return pitch?.headquarters?.name?.trim() || pitch?.club?.clubName?.trim() || null;
}

@Injectable({
  providedIn: 'root',
})
export class VenueService {
  private readonly http = inject(HttpClient);
  private readonly headquartersUrl = `${environment.apiUrl}/headquarters`;
  private readonly pitchesUrl = `${environment.apiUrl}/pitches`;

  getHeadquarters(): Observable<HeadquartersItem[]> {
    return this.http.get<HeadquartersItem[]>(this.headquartersUrl);
  }

  getPitches(filters?: { headquartersKey?: number; clubKey?: number }): Observable<PitchItem[]> {
    let params = new HttpParams();
    if (filters?.headquartersKey != null) {
      params = params.set('headquartersKey', String(filters.headquartersKey));
    }
    if (filters?.clubKey != null) {
      params = params.set('clubKey', String(filters.clubKey));
    }
    return this.http.get<PitchItem[]>(this.pitchesUrl, { params });
  }
}
