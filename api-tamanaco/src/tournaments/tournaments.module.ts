import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentsModule } from '../payments/payments.module';
import { SharedModule } from '../shared/shared.module';
import { StorageModule } from '../storage/storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TournamentsService } from './services/tournaments.service';
import { ParticipationsService } from './services/participations.service';
import { TournamentsController } from './controllers/tournaments.controller';
import { ParticipationsController } from './controllers/participations.controller';
import { StagesController } from './controllers/stages.controller';
import { MatchesController } from './controllers/matches.controller';
import { SeedingService } from './services/seeding.service';
import { StageEngineService } from './services/stage-engine.service';
import { StagesService } from './services/stages.service';
import { TemplateGeneratorService } from './services/template-generator.service';
import { StandingsService } from './services/standings.service';
import { ProgressionService } from './services/progression.service';
import { MatchesService } from './services/matches.service';
import { TournamentsSelfService } from './services/tournaments-self.service';
import { TournamentsPdfExportService } from './services/tournaments-pdf-export.service';
import { MatchProposalsService } from './services/match-proposals.service';
import { TournamentSummaryService } from './services/tournament-summary.service';
import { Participation } from './entities/participation.entity';
import { Tournament } from './entities/tournament.entity';
import { TournamentRepository } from './repositories/tournament.repository';
import { TournamentStage } from './entities/tournament-stage.entity';
import { TournamentStageLink } from './entities/tournament-stage-link.entity';
import { StageParticipation } from './entities/stage-participation';
import { Match } from './entities/match.entity';
import { MatchResultProposal } from './entities/match-result-proposal.entity';
import { MatchStatus } from './entities/match-status.entity';
import { RecordStatusMatch } from './entities/record-status-match.entity';
import { Set } from './entities/set.entity';
import { PlayerMatch } from './entities/player-match.entity';
import { PitchMatch } from './entities/pitch-match.entity';
import { Player } from '../players/entities/player.entity';
import { Double } from '../players/entities/double.entity';
import { PlayerDouble } from '../players/entities/player-double.entity';
import { Account } from '../payments/entities/account.entity';
import { Charge } from '../payments/entities/charge.entity';
import { Payment } from '../payments/entities/payment.entity';
import { PaymentAllocation } from '../payments/entities/payment-allocation.entity';
import { PlayerTennisCategory } from '../tennis-categories/entities/player-tennis-category.entity';

@Module({
  imports: [
    PaymentsModule,
    SharedModule,
    StorageModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Tournament,
      Participation,
      TournamentStage,
      TournamentStageLink,
      StageParticipation,
      Match,
      MatchResultProposal,
      MatchStatus,
      RecordStatusMatch,
      Set,
      PlayerMatch,
      PitchMatch,
      Player,
      Double,
      PlayerDouble,
      Account,
      Charge,
      Payment,
      PaymentAllocation,
      PlayerTennisCategory,
    ]),
  ],
  controllers: [
    TournamentsController,
    ParticipationsController,
    StagesController,
    MatchesController,
  ],
  providers: [
    TournamentsService,
    TournamentsSelfService,
    ParticipationsService,
    StagesService,
    StageEngineService,
    SeedingService,
    TemplateGeneratorService,
    StandingsService,
    ProgressionService,
    MatchesService,
    MatchProposalsService,
    TournamentSummaryService,
    TournamentsPdfExportService,
    TournamentRepository,
  ],
})
export class TournamentsModule {}
