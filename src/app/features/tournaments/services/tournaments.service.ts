import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  AdminPendingMatchesResponse,
  CategoryOption,
  DeleteStageResponse,
  DeleteTournamentResponse,
  EntryType,
  GlobalStandingsResponse,
  MatchRescheduleReason,
  MatchScheduleResponse,
  MatchSetScore,
  ParticipationDetail,
  ParticipantTournamentStats,
  PlayerDetailsApiItem,
  PlayerTournamentView,
  ReplaceParticipantResponse,
  RescheduleMatchResponse,
  ResolveDisputePayload,
  ScheduleMatchPayload,
  StageConfig,
  StageControlMode,
  StageFormat,
  StageLinkType,
  StageStandings,
  TournamentBranch,
  TournamentDeleteImpact,
  TournamentDetail,
  TournamentDisputeItem,
  TournamentGraph,
  TournamentItem,
  TournamentModality,
  TournamentPaymentHandling,
  TournamentStatus,
  TournamentSummaryResponse,
  TournamentTemplateType,
  TournamentWarning,
} from '../models/tournament.model';

export type { TournamentItem } from '../models/tournament.model';

@Injectable({
  providedIn: 'root',
})
export class TournamentsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/tournaments`;

  findAll(filters?: {
    status?: string;
    modality?: string;
    branch?: TournamentBranch;
    categoryKey?: number | string;
    search?: string;
  }): Observable<TournamentItem[]> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.modality) params = params.set('modality', filters.modality);
    if (filters?.branch) params = params.set('branch', filters.branch);
    if (filters?.categoryKey) params = params.set('categoryKey', String(filters.categoryKey));
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<TournamentItem[]>(this.apiUrl, { params });
  }

  findOne(tourKey: number): Observable<TournamentDetail> {
    return this.http.get<TournamentDetail>(`${this.apiUrl}/${tourKey}`);
  }

  getTournamentSummary(tourKey: number): Observable<TournamentSummaryResponse> {
    return this.http.get<TournamentSummaryResponse>(`${this.apiUrl}/${tourKey}/summary`);
  }

  create(payload: {
    tourName: string;
    tourDescription?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    status?: TournamentStatus;
    modality: TournamentModality;
    branch?: TournamentBranch;
    defaultFee?: number;
    logo: string;
    banner?: string | null;
    sponsorImage?: string | null;
    primaryColor?: string;
    secondaryColor?: string | null;
    tertiaryColor?: string | null;
    categoryKey: number;
  }): Observable<TournamentDetail> {
    return this.http.post<TournamentDetail>(this.apiUrl, payload);
  }

  update(
    tourKey: number,
    payload: Partial<{
      tourName: string;
      tourDescription: string | null;
      startDate: string | null;
      endDate: string | null;
      status: TournamentStatus;
      modality: TournamentModality;
      branch: TournamentBranch;
      defaultFee: number;
      logo: string;
      banner: string | null;
      sponsorImage: string | null;
      primaryColor: string;
      secondaryColor: string | null;
      tertiaryColor: string | null;
      categoryKey: number;
    }>,
  ): Observable<TournamentDetail> {
    return this.http.patch<TournamentDetail>(`${this.apiUrl}/${tourKey}`, payload);
  }

  getDeleteImpact(tourKey: number): Observable<TournamentDeleteImpact> {
    return this.http.get<TournamentDeleteImpact>(`${this.apiUrl}/${tourKey}/delete-impact`);
  }

  remove(
    tourKey: number,
    paymentHandling?: TournamentPaymentHandling,
  ): Observable<DeleteTournamentResponse> {
    let params = new HttpParams();
    if (paymentHandling) {
      params = params.set('paymentHandling', paymentHandling);
    }
    return this.http.delete<DeleteTournamentResponse>(`${this.apiUrl}/${tourKey}`, { params });
  }

  getMyTournaments(): Observable<PlayerTournamentView[]> {
    return this.http.get<PlayerTournamentView[]>(`${this.apiUrl}/my-tournaments`);
  }

  registerParticipation(
    tourKey: number,
    payload: {
      playerKey?: number;
      playerOneKey?: number;
      playerTwoKey?: number;
      tournamentAmount?: number;
    },
  ): Observable<{
    participation: ParticipationDetail;
    charges: any[];
    warnings: TournamentWarning[];
  }> {
    return this.http.post<any>(`${this.apiUrl}/${tourKey}/participations`, payload);
  }

  removeParticipation(tourKey: number, parKey: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${tourKey}/participations/${parKey}`);
  }

  getGraph(tourKey: number): Observable<TournamentGraph> {
    return this.http.get<TournamentGraph>(`${this.apiUrl}/${tourKey}/stages`);
  }

  applyTemplate(
    tourKey: number,
    payload: {
      template: TournamentTemplateType;
      controlMode: StageControlMode;
      stageConfig?: StageConfig;
      assignAllParticipants?: boolean;
    },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/templates/apply`, payload);
  }

  createStage(
    tourKey: number,
    payload: {
      stageName: string;
      format: StageFormat;
      controlMode: StageControlMode;
      stageOrder?: number;
      stageConfig?: StageConfig;
    },
  ): Observable<{
    tournamentStageKey: number;
    stageName: string;
    format: StageFormat;
    controlMode: StageControlMode;
  }> {
    return this.http.post<{
      tournamentStageKey: number;
      stageName: string;
      format: StageFormat;
      controlMode: StageControlMode;
    }>(`${this.apiUrl}/${tourKey}/stages`, payload);
  }

  updateStage(
    tourKey: number,
    stageKey: number,
    payload: Partial<{
      stageName: string;
      format: StageFormat;
      controlMode: StageControlMode;
      stageOrder: number;
      stageConfig: StageConfig;
    }>,
  ): Observable<any> {
    return this.http.patch(`${this.apiUrl}/${tourKey}/stages/${stageKey}`, payload);
  }

  deleteStage(tourKey: number, stageKey: number): Observable<DeleteStageResponse> {
    return this.http.delete<DeleteStageResponse>(`${this.apiUrl}/${tourKey}/stages/${stageKey}`);
  }

  createLink(
    tourKey: number,
    payload: { sourceStageKey: number; targetStageKey: number; linkType?: StageLinkType },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/links`, payload);
  }

  deleteLink(tourKey: number, linkKey: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${tourKey}/stages/links/${linkKey}`);
  }

  assignParticipants(
    tourKey: number,
    stageKey: number,
    participants: Array<{
      participationKey: number;
      seedNumber?: number | null;
      entryType?: EntryType;
      manualSlot?: number | null;
    }>,
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/participants`, {
      participants,
    });
  }

  generateStage(tourKey: number, stageKey: number, forceReset = false): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/generate`, {
      forceReset,
    });
  }

  confirmStage(tourKey: number, stageKey: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/confirm`, {});
  }

  replaceParticipant(
    tourKey: number,
    stageKey: number,
    payload: {
      groupStageKey: number;
      outgoingParticipationKey: number;
      incomingParticipationKey: number;
      confirmResetPlayedMatches?: boolean;
    },
  ): Observable<ReplaceParticipantResponse> {
    return this.http.post<ReplaceParticipantResponse>(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/replace-participant`,
      payload,
    );
  }

  swapParticipants(
    tourKey: number,
    stageKey: number,
    payload: {
      sourceStageKey: number;
      sourceParticipationKey: number;
      targetStageKey: number;
      targetParticipationKey: number;
      confirmResetPlayedMatches?: boolean;
    },
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/swap`, payload);
  }

  swissNextRound(tourKey: number, stageKey: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${stageKey}/swiss/next-round`, {});
  }

  updateManualMatch(
    tourKey: number,
    stageKey: number,
    matchKey: number,
    payload: {
      slot1ParticipationKey?: number | null;
      slot2ParticipationKey?: number | null;
      isBye?: boolean;
    },
  ): Observable<any> {
    return this.http.patch(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/matches/${matchKey}`,
      payload,
    );
  }

  recordMatchResult(
    tourKey: number,
    matchKey: number,
    payload: {
      status: 'COMPLETED' | 'WALKOVER' | 'RETIRED';
      winnerSlot?: 1 | 2;
      sets?: MatchSetScore[];
    },
  ): Observable<any> {
    return this.http.put(`${this.apiUrl}/${tourKey}/matches/${matchKey}/result`, payload);
  }

  scheduleMatch(
    tourKey: number,
    matchKey: number,
    payload: ScheduleMatchPayload,
  ): Observable<MatchScheduleResponse> {
    return this.http.patch<MatchScheduleResponse>(
      `${this.apiUrl}/${tourKey}/matches/${matchKey}/schedule`,
      payload,
    );
  }

  rescheduleMatch(
    tourKey: number,
    matchKey: number,
    reason: MatchRescheduleReason,
  ): Observable<RescheduleMatchResponse> {
    return this.http.post<RescheduleMatchResponse>(
      `${this.apiUrl}/${tourKey}/matches/${matchKey}/reschedule`,
      { reason },
    );
  }

  getStandings(tourKey: number, stageKey: number): Observable<StageStandings> {
    return this.http.get<StageStandings>(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/standings`,
    );
  }

  getGlobalStandings(
    tourKey: number,
    options?: { stageKey?: number | null; normalizeByPlayed?: boolean },
  ): Observable<GlobalStandingsResponse> {
    let params = new HttpParams();
    if (options?.stageKey != null && options.stageKey > 0) {
      params = params.set('stageKey', String(options.stageKey));
    }
    if (options?.normalizeByPlayed != null) {
      params = params.set('normalizeByPlayed', String(options.normalizeByPlayed));
    }
    return this.http.get<GlobalStandingsResponse>(
      `${this.apiUrl}/${tourKey}/global-standings`,
      { params },
    );
  }

  getParticipantStats(
    tourKey: number,
    parKey: number,
  ): Observable<ParticipantTournamentStats> {
    return this.http.get<ParticipantTournamentStats>(
      `${this.apiUrl}/${tourKey}/participants/${parKey}/stats`,
    );
  }

  getMyTournamentStats(tourKey: number): Observable<ParticipantTournamentStats> {
    return this.http.get<ParticipantTournamentStats>(
      `${this.apiUrl}/my-tournaments/${tourKey}/my-stats`,
    );
  }

  getPortalParticipantStats(
    tourKey: number,
    parKey: number,
  ): Observable<ParticipantTournamentStats> {
    return this.http.get<ParticipantTournamentStats>(
      `${this.apiUrl}/portal/${tourKey}/participants/${parKey}/stats`,
    );
  }

  exportStageStandingsPdf(
    tourKey: number,
    stageKey: number,
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/standings/export`,
      { observe: 'response', responseType: 'blob' },
    );
  }

  exportGlobalStandingsPdf(
    tourKey: number,
    options?: { stageKey?: number | null; normalizeByPlayed?: boolean },
  ): Observable<HttpResponse<Blob>> {
    let params = new HttpParams();
    if (options?.stageKey != null && options.stageKey > 0) {
      params = params.set('stageKey', String(options.stageKey));
    }
    if (options?.normalizeByPlayed != null) {
      params = params.set('normalizeByPlayed', String(options.normalizeByPlayed));
    }
    return this.http.get(`${this.apiUrl}/${tourKey}/global-standings/export`, {
      params,
      observe: 'response',
      responseType: 'blob',
    });
  }

  exportBracketPdf(
    tourKey: number,
    stageKey: number,
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/bracket/export`,
      { observe: 'response', responseType: 'blob' },
    );
  }

  exportMyStageStandingsPdf(
    tourKey: number,
    stageKey: number,
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(
      `${this.apiUrl}/my-tournaments/${tourKey}/stages/${stageKey}/standings/export`,
      { observe: 'response', responseType: 'blob' },
    );
  }

  exportMyGlobalStandingsPdf(
    tourKey: number,
    options?: { stageKey?: number | null; normalizeByPlayed?: boolean },
  ): Observable<HttpResponse<Blob>> {
    let params = new HttpParams();
    if (options?.stageKey != null && options.stageKey > 0) {
      params = params.set('stageKey', String(options.stageKey));
    }
    if (options?.normalizeByPlayed != null) {
      params = params.set('normalizeByPlayed', String(options.normalizeByPlayed));
    }
    return this.http.get(
      `${this.apiUrl}/my-tournaments/${tourKey}/global-standings/export`,
      { params, observe: 'response', responseType: 'blob' },
    );
  }

  exportMyBracketPdf(
    tourKey: number,
    stageKey: number,
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(
      `${this.apiUrl}/my-tournaments/${tourKey}/stages/${stageKey}/bracket/export`,
      { observe: 'response', responseType: 'blob' },
    );
  }

  setManualTiebreak(
    tourKey: number,
    stageKey: number,
    rankings: Array<{ participationKey: number; rank: number }>,
  ): Observable<StageStandings> {
    return this.http.patch<StageStandings>(
      `${this.apiUrl}/${tourKey}/stages/${stageKey}/manual-tiebreak`,
      { rankings },
    );
  }

  promoteStage(
    tourKey: number,
    sourceStageKey: number,
    targetStageKey: number,
    autoGenerate = false,
  ): Observable<any> {
    return this.http.post(`${this.apiUrl}/${tourKey}/stages/${sourceStageKey}/promote`, {
      targetStageKey,
      autoGenerate,
    });
  }

  getCategories(): Observable<CategoryOption[]> {
    return this.http.get<CategoryOption[]>(`${environment.apiUrl}/tennis-categories`);
  }

  getPlayers(): Observable<PlayerDetailsApiItem[]> {
    return this.http.get<PlayerDetailsApiItem[]>(`${environment.apiUrl}/players/details`);
  }

  getAdminPendingMatches(tourKey?: number): Observable<AdminPendingMatchesResponse> {
    let params = new HttpParams();
    if (tourKey != null) {
      params = params.set('tourKey', String(tourKey));
    }
    return this.http.get<AdminPendingMatchesResponse>(`${this.apiUrl}/admin/pending-matches`, {
      params,
    });
  }

  getTournamentDisputes(
    tourKey: number,
    includeResolved = false,
  ): Observable<TournamentDisputeItem[]> {
    const params = includeResolved ? new HttpParams().set('includeResolved', 'true') : undefined;
    return this.http.get<TournamentDisputeItem[]>(`${this.apiUrl}/${tourKey}/disputes`, {
      params,
    });
  }

  resolveDispute(
    tourKey: number,
    proposalKey: number,
    payload: ResolveDisputePayload,
  ): Observable<{ proposal: TournamentDisputeItem; officialResult: unknown }> {
    return this.http.post<{ proposal: TournamentDisputeItem; officialResult: unknown }>(
      `${this.apiUrl}/${tourKey}/disputes/${proposalKey}/resolve`,
      payload,
    );
  }
}
