import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  AccountProfile,
  CreateProfilePayload,
  DeleteAccountResponse,
  ResetPasswordResponse,
  ResetProfilePasswordPayload,
  RoleWithPermissions,
  UnlinkedPlayer,
  UpdateProfileEmailPayload,
  UpdateProfileRolesPayload,
} from '../../../shared/models/account.model';

@Injectable({
  providedIn: 'root',
})
export class AccountsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl.replace(/\/+$/, '')}/accounts`;

  getProfiles(): Observable<AccountProfile[]> {
    return this.http.get<AccountProfile[]>(`${this.baseUrl}/profiles`);
  }

  getRoles(): Observable<RoleWithPermissions[]> {
    return this.http.get<RoleWithPermissions[]>(`${this.baseUrl}/roles`);
  }

  getUnlinkedPlayers(): Observable<UnlinkedPlayer[]> {
    return this.http.get<UnlinkedPlayer[]>(`${this.baseUrl}/unlinked-players`);
  }

  createProfile(payload: CreateProfilePayload): Observable<AccountProfile> {
    return this.http.post<AccountProfile>(`${this.baseUrl}/profiles`, payload);
  }

  updateProfileRoles(
    profileKey: number,
    payload: UpdateProfileRolesPayload,
  ): Observable<AccountProfile> {
    return this.http.put<AccountProfile>(
      `${this.baseUrl}/profiles/${profileKey}/roles`,
      payload,
    );
  }

  updateProfileEmail(
    profileKey: number,
    payload: UpdateProfileEmailPayload,
  ): Observable<AccountProfile> {
    return this.http.patch<AccountProfile>(
      `${this.baseUrl}/profiles/${profileKey}/email`,
      payload,
    );
  }

  resetProfilePassword(
    profileKey: number,
    payload: ResetProfilePasswordPayload,
  ): Observable<ResetPasswordResponse> {
    return this.http.patch<ResetPasswordResponse>(
      `${this.baseUrl}/profiles/${profileKey}/password`,
      payload,
    );
  }

  deleteProfile(profileKey: number): Observable<DeleteAccountResponse> {
    return this.http.delete<DeleteAccountResponse>(
      `${this.baseUrl}/profiles/${profileKey}`,
    );
  }
}
