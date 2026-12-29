import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ReplaceParticipantModal } from './replace-participant-modal';
import { TournamentsService } from '../../services/tournaments.service';

describe('ReplaceParticipantModal (SPEC-037 Esc. 3 & 4)', () => {
  let fixture: ComponentFixture<ReplaceParticipantModal>;
  let component: ReplaceParticipantModal;
  let svc: {
    replaceParticipant: ReturnType<typeof vi.fn>;
    swapParticipants: ReturnType<typeof vi.fn>;
  };

  const baseOutgoing = {
    participationKey: 3,
    label: 'Carlos Pérez',
    seedNumber: null,
    position: 2,
    played: 0,
    won: 0,
    lost: 0,
    walkoverWins: 0,
    walkoverLosses: 0,
    setsWon: 0,
    setsLost: 0,
    setsDiff: 0,
    gamesWon: 0,
    gamesLost: 0,
    gamesDiff: 0,
    points: 0,
    rankingPosition: null,
    manualTiebreakRank: null,
    qualified: false,
    isTied: false,
    groupStageKey: 11,
    groupName: 'Grupo A',
  };

  const participations = [
    { partKey: 3, tournament_tourKey: 7, tournamentAmount: 0, startDate: null, endDate: null, player_profileKey: 30, double_doubleKey: null, label: 'Carlos Pérez', players: [], charges: [] },
    { partKey: 9, tournament_tourKey: 7, tournamentAmount: 0, startDate: null, endDate: null, player_profileKey: 90, double_doubleKey: null, label: 'Ana Gómez', players: [], charges: [] },
  ];

  beforeEach(async () => {
    svc = {
      replaceParticipant: vi.fn().mockReturnValue(
        of({
          groupStageKey: 11,
          outgoingParticipationKey: 3,
          incomingParticipationKey: 9,
          updatedMatches: 1,
          resetMatchesCount: 1,
        }),
      ),
      swapParticipants: vi.fn().mockReturnValue(of({ resetMatchesCount: 0 })),
    };

    await TestBed.configureTestingModule({
      imports: [ReplaceParticipantModal],
      providers: [{ provide: TournamentsService, useValue: svc }],
    }).compileComponents();

    fixture = TestBed.createComponent(ReplaceParticipantModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('stageKey', 10);
    fixture.componentRef.setInput('groupStageKey', 11);
    fixture.componentRef.setInput('groupName', 'Grupo A');
    fixture.componentRef.setInput('modality', 'SINGLES');
    fixture.componentRef.setInput('outgoing', baseOutgoing);
    fixture.componentRef.setInput('participations', participations);
    fixture.componentRef.setInput('allGroups', [
      { groupStageKey: 11, groupName: 'Grupo A', rows: [baseOutgoing] },
    ]);
  });

  it('allows immediate replacement when outgoing has 0 played matches even if others played', () => {
    fixture.componentRef.setInput('matchesByGroup', {
      11: [
        {
          matchKey: 1,
          stageKey: 11,
          roundNumber: 1,
          matchOrder: 1,
          isBye: false,
          isWalkover: false,
          isRetired: false,
          status: 'COMPLETED',
          nextWinnerMatchKey: null,
          nextWinnerSlot: null,
          nextLoserMatchKey: null,
          nextLoserSlot: null,
          winnerParticipationKey: 1,
          slots: [
            { slotNumber: 1, participationKey: 1, label: 'P1', seedNumber: null, entryType: null },
            { slotNumber: 2, participationKey: 2, label: 'P2', seedNumber: null, entryType: null },
          ],
          sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 2 }],
        },
      ],
    });
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(component.affectedPlayedMatches()).toHaveLength(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin partidos jugados');

    component.selectedReplaceKey.set(9);
    fixture.detectChanges();
    expect(component.canSubmit()).toBe(true);

    component.submit();
    expect(svc.replaceParticipant).toHaveBeenCalledWith(7, 10, {
      groupStageKey: 11,
      outgoingParticipationKey: 3,
      incomingParticipationKey: 9,
      confirmResetPlayedMatches: false,
    });
  });

  it('requires explicit confirmation checkbox when outgoing has >= 1 played match', () => {
    fixture.componentRef.setInput('matchesByGroup', {
      11: [
        {
          matchKey: 2,
          stageKey: 11,
          roundNumber: 1,
          matchOrder: 2,
          isBye: false,
          isWalkover: false,
          isRetired: false,
          status: 'COMPLETED',
          nextWinnerMatchKey: null,
          nextWinnerSlot: null,
          nextLoserMatchKey: null,
          nextLoserSlot: null,
          winnerParticipationKey: 3,
          slots: [
            { slotNumber: 1, participationKey: 3, label: 'Carlos Pérez', seedNumber: null, entryType: null },
            { slotNumber: 2, participationKey: 4, label: 'Luis Díaz', seedNumber: null, entryType: null },
          ],
          sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 }],
        },
      ],
    });
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(component.affectedPlayedMatches()).toHaveLength(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Se borrarán 1 resultado(s)');

    component.selectedReplaceKey.set(9);
    fixture.detectChanges();
    expect(component.canSubmit()).toBe(false);

    component.confirmReset.set(true);
    fixture.detectChanges();
    expect(component.canSubmit()).toBe(true);

    component.submit();
    expect(svc.replaceParticipant).toHaveBeenCalledWith(7, 10, {
      groupStageKey: 11,
      outgoingParticipationKey: 3,
      incomingParticipationKey: 9,
      confirmResetPlayedMatches: true,
    });
  });
});
