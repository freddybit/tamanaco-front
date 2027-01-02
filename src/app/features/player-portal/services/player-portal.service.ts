import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { LoginResponse } from '../../../shared/models/auth.model';
import type {
  CreateMatchProposalPayload,
  DeactivateProfilePayload,
  DirectoryPlayerDetail,
  DirectoryPlayerSummary,
  DisputeMatchProposalPayload,
  MyPlayerProfile,
  PendingResultsSummaryResponse,
  PlayerMatchHistoryResponse,
  PortalMatchProposalSummary,
  PortalTournamentDetail,
  PortalTournamentSummary,
  UpdateMyEmailPayload,
  UpdateMyPasswordPayload,
  UpdateMyPlayerProfilePayload,
} from '../../../shared/models/player-portal.model';
import type {
  MatchScheduleRespondAction,
  ParticipantTournamentStats,
  PlayerTournamentView,
  RespondMatchScheduleResponse,
} from '../../tournaments/models/tournament.model';

export interface SimpleClubOption {
  clubKey: number;
  clubName: string;
}

export interface SimplePlaceOption {
  placeKey: number;
  name: string;
  type: string;
  place_placeKey?: number | null;
}

@Injectable({
  providedIn: 'root',
})
export class PlayerPortalService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  readonly pendingActionableCount = signal<number>(0);

  getMyProfile(): Observable<MyPlayerProfile> {
    return this.http.get<MyPlayerProfile>(`${this.apiUrl}/players/me`);
  }

  updateMyProfile(payload: UpdateMyPlayerProfilePayload): Observable<MyPlayerProfile> {
    return this.http.patch<MyPlayerProfile>(`${this.apiUrl}/players/me`, payload);
  }

  deactivateMyProfile(payload: DeactivateProfilePayload): Observable<{ deactivated: true }> {
    return this.http.request<{ deactivated: true }>('DELETE', `${this.apiUrl}/players/me`, {
      body: payload,
    });
  }

  updateMyEmail(payload: UpdateMyEmailPayload): Observable<LoginResponse> {
    return this.http.patch<LoginResponse>(`${this.apiUrl}/auth/me/email`, payload);
  }

  updateMyPassword(payload: UpdateMyPasswordPayload): Observable<{ updated: true }> {
    return this.http.patch<{ updated: true }>(`${this.apiUrl}/auth/me/password`, payload);
  }

  listDirectory(filters?: {
    search?: string;
    sex?: string;
    clubKey?: number | null;
  }): Observable<DirectoryPlayerSummary[]> {
    let params = new HttpParams();
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters?.sex) params = params.set('sex', filters.sex);
    if (filters?.clubKey) params = params.set('clubKey', String(filters.clubKey));
    return this.http.get<DirectoryPlayerSummary[]>(`${this.apiUrl}/players/directory`, { params });
  }

  getDirectoryPlayer(profileKey: number): Observable<DirectoryPlayerDetail> {
    return this.http.get<DirectoryPlayerDetail>(`${this.apiUrl}/players/directory/${profileKey}`);
  }

  getDirectoryPlayerMatches(profileKey: number): Observable<PlayerMatchHistoryResponse> {
    return this.http.get<PlayerMatchHistoryResponse>(
      `${this.apiUrl}/players/directory/${profileKey}/matches`,
    );
  }

  getMyMatches(): Observable<PlayerMatchHistoryResponse> {
    return this.http.get<PlayerMatchHistoryResponse>(`${this.apiUrl}/players/me/matches`);
  }

  getMyTournaments(): Observable<PortalTournamentSummary[]> {
    return this.http.get<PortalTournamentSummary[]>(`${this.apiUrl}/tournaments/portal/my`);
  }

  getMyTournamentsDetailed(): Observable<PlayerTournamentView[]> {
    return this.http.get<PlayerTournamentView[]>(`${this.apiUrl}/tournaments/my-tournaments`);
  }

  getExploreTournaments(filters?: {
    search?: string;
    status?: string;
    modality?: string;
  }): Observable<PortalTournamentSummary[]> {
    let params = new HttpParams();
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.modality) params = params.set('modality', filters.modality);
    return this.http.get<PortalTournamentSummary[]>(`${this.apiUrl}/tournaments/portal/explore`, {
      params,
    });
  }

  getPortalTournamentDetail(tourKey: number): Observable<PortalTournamentDetail> {
    return this.http.get<PortalTournamentDetail>(`${this.apiUrl}/tournaments/portal/${tourKey}`);
  }

  getPortalParticipantStats(
    tourKey: number,
    parKey: number,
  ): Observable<ParticipantTournamentStats> {
    return this.http.get<ParticipantTournamentStats>(
      `${this.apiUrl}/tournaments/portal/${tourKey}/participants/${parKey}/stats`,
    );
  }

  listClubs(): Observable<SimpleClubOption[]> {
    return this.http.get<SimpleClubOption[]>(`${this.apiUrl}/clubs`);
  }

  listPlaces(): Observable<SimplePlaceOption[]> {
    return this.http.get<SimplePlaceOption[]>(`${this.apiUrl}/place`);
  }

  listPlacesByParent(parentKey: number): Observable<SimplePlaceOption[]> {
    return this.http.get<SimplePlaceOption[]>(`${this.apiUrl}/place/parent/${parentKey}`);
  }

  getPendingResults(): Observable<PendingResultsSummaryResponse> {
    return this.http
      .get<PendingResultsSummaryResponse>(`${this.apiUrl}/tournaments/portal/pending-results`)
      .pipe(tap((res) => this.pendingActionableCount.set(res.totalActionable ?? 0)));
  }

  refreshPendingCount(): void {
    this.getPendingResults().subscribe({
      error: () => {
        // Non-blocking badge refresh
      },
    });
  }

  proposeMatchResult(
    tourKey: number,
    matchKey: number,
    payload: CreateMatchProposalPayload,
  ): Observable<PortalMatchProposalSummary> {
    return this.http
      .post<PortalMatchProposalSummary>(
        `${this.apiUrl}/tournaments/portal/${tourKey}/matches/${matchKey}/proposal`,
        payload,
      )
      .pipe(tap(() => this.refreshPendingCount()));
  }

  updateMatchProposal(
    tourKey: number,
    matchKey: number,
    payload: CreateMatchProposalPayload,
  ): Observable<PortalMatchProposalSummary> {
    return this.http
      .patch<PortalMatchProposalSummary>(
        `${this.apiUrl}/tournaments/portal/${tourKey}/matches/${matchKey}/proposal`,
        payload,
      )
      .pipe(tap(() => this.refreshPendingCount()));
  }

  cancelMatchProposal(
    tourKey: number,
    matchKey: number,
  ): Observable<{ cancelled: true; proposalKey: number }> {
    return this.http
      .delete<{ cancelled: true; proposalKey: number }>(
        `${this.apiUrl}/tournaments/portal/${tourKey}/matches/${matchKey}/proposal`,
      )
      .pipe(tap(() => this.refreshPendingCount()));
  }

  confirmMatchProposal(
    tourKey: number,
    matchKey: number,
  ): Observable<{ proposal: PortalMatchProposalSummary; officialResult: unknown }> {
    return this.http
      .post<{ proposal: PortalMatchProposalSummary; officialResult: unknown }>(
        `${this.apiUrl}/tournaments/portal/${tourKey}/matches/${matchKey}/proposal/confirm`,
        {},
      )
      .pipe(tap(() => this.refreshPendingCount()));
  }

  disputeMatchProposal(
    tourKey: number,
    matchKey: number,
    payload: DisputeMatchProposalPayload,
  ): Observable<PortalMatchProposalSummary> {
    return this.http
      .post<PortalMatchProposalSummary>(
        `${this.apiUrl}/tournaments/portal/${tourKey}/matches/${matchKey}/proposal/dispute`,
        payload,
      )
      .pipe(tap(() => this.refreshPendingCount()));
  }

  respondMatchSchedule(
    tourKey: number,
    matchKey: number,
    action: MatchScheduleRespondAction,
  ): Observable<RespondMatchScheduleResponse> {
    return this.http.post<RespondMatchScheduleResponse>(
      `${this.apiUrl}/tournaments/portal/${tourKey}/matches/${matchKey}/schedule/respond`,
      { action },
    );
  }
}
