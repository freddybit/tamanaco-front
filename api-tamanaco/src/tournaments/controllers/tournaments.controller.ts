import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { TournamentsService } from '../services/tournaments.service';
import { TournamentsSelfService } from '../services/tournaments-self.service';
import { TournamentsPdfExportService } from '../services/tournaments-pdf-export.service';
import { StandingsService } from '../services/standings.service';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { TournamentsQueryDto } from '../dto/tournaments-query.dto';
import { DeleteTournamentQueryDto } from '../dto/delete-tournament-query.dto';
import { GlobalStandingsQueryDto } from '../dto/global-standings-query.dto';
import { EmptyExportQueryDto } from '../dto/empty-export-query.dto';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

@Controller('tournaments')
export class TournamentsController {
  constructor(
    private readonly tournamentsService: TournamentsService,
    private readonly tournamentsSelfService: TournamentsSelfService,
    private readonly tournamentsPdfExportService: TournamentsPdfExportService,
    private readonly standingsService: StandingsService,
  ) {}

  private sendPdfResponse(
    res: Response,
    result: { buffer: Buffer; contentType: string; filename: string },
  ): void {
    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(result.buffer);
  }

  @RequirePermissions('tournaments:create')
  @Post()
  create(
    @Body() createTournamentDto: CreateTournamentDto,
    @CurrentUser() user: AuthUserDto,
  ) {
    return this.tournamentsService.create(createTournamentDto, user);
  }

  @RequirePermissions('tournaments:read')
  @Get()
  findAll(@Query() filters: TournamentsQueryDto) {
    return this.tournamentsService.findAll(filters);
  }

  // Must remain BEFORE ':id' so NestJS does not try to ParseIntPipe('my-tournaments')
  @RequirePermissions('tournaments:read_self')
  @Get('my-tournaments')
  getMyTournaments(@CurrentUser() user: AuthUserDto) {
    return this.tournamentsSelfService.getMyTournaments(user);
  }

  @RequirePermissions('tournaments:read_self')
  @Get('my-tournaments/:tourKey/my-stats')
  async getMyTournamentStats(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Query() _query: EmptyExportQueryDto,
    @CurrentUser() user: AuthUserDto,
  ) {
    const parKey =
      await this.tournamentsSelfService.findMyParticipationKeyInTournament(
        user,
        tourKey,
      );
    const stats = await this.standingsService.getParticipantTournamentStats(
      tourKey,
      parKey,
    );
    return {
      ...stats,
      players: stats.players.map((pl) => ({
        ...pl,
        docNumber: pl.profileKey === user.playerKey ? pl.docNumber : null,
      })),
    };
  }

  @RequirePermissions('tournaments:read')
  @Get('my-tournaments/:tourKey/stages/:stageKey/standings/export')
  async exportMyStageStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Query() _query: EmptyExportQueryDto,
    @CurrentUser() user: AuthUserDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    await this.tournamentsSelfService.assertPlayerEnrolledInTournament(user, tourKey);
    const result = await this.tournamentsPdfExportService.exportStageStandingsPdf(
      tourKey,
      stageKey,
    );
    this.sendPdfResponse(res, result);
  }

  @RequirePermissions('tournaments:read')
  @Get('my-tournaments/:tourKey/global-standings/export')
  async exportMyGlobalStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Query() query: GlobalStandingsQueryDto,
    @CurrentUser() user: AuthUserDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    await this.tournamentsSelfService.assertPlayerEnrolledInTournament(user, tourKey);
    const result = await this.tournamentsPdfExportService.exportGlobalStandingsPdf(
      tourKey,
      {
        stageKey: query.stageKey,
        normalizeByPlayed: query.normalizeByPlayed,
      },
    );
    this.sendPdfResponse(res, result);
  }

  @RequirePermissions('tournaments:read')
  @Get('my-tournaments/:tourKey/stages/:stageKey/bracket/export')
  async exportMyBracket(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Query() _query: EmptyExportQueryDto,
    @CurrentUser() user: AuthUserDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    await this.tournamentsSelfService.assertPlayerEnrolledInTournament(user, tourKey);
    const result = await this.tournamentsPdfExportService.exportBracketPdf(
      tourKey,
      stageKey,
    );
    this.sendPdfResponse(res, result);
  }

  // Player Portal routes (SPEC-039) — MUST remain BEFORE ':id'
  @RequirePermissions('tournaments:read_self')
  @Get('portal/my')
  getPortalMyTournaments(@CurrentUser() user: AuthUserDto) {
    return this.tournamentsSelfService.getMyTournamentsSummary(user);
  }

  @RequirePermissions('tournaments:read_portal')
  @Get('portal/explore')
  getPortalExploreTournaments(
    @CurrentUser() user: AuthUserDto,
    @Query() filters: TournamentsQueryDto,
  ) {
    return this.tournamentsSelfService.getExploreTournaments(user, filters);
  }

  @RequireAnyPermission('tournaments:read_portal', 'tournaments:read_self', 'tournaments:read')
  @Get('portal/:tourKey/participants/:parKey/stats')
  getPortalParticipantStats(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('parKey', ParseIntPipe) parKey: number,
    @CurrentUser() user: AuthUserDto,
  ) {
    return this.tournamentsSelfService.getPortalParticipantStats(user, tourKey, parKey);
  }

  @RequireAnyPermission('tournaments:read_portal', 'tournaments:read_self', 'tournaments:read')
  @Get('portal/:tourKey')
  getPortalTournamentDetail(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @CurrentUser() user: AuthUserDto,
  ) {
    return this.tournamentsSelfService.getPortalTournamentDetail(user, tourKey);
  }

  @RequirePermissions('tournaments:read')
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.tournamentsService.findOne(id);
  }

  @RequirePermissions('tournaments:delete')
  @Get(':id/delete-impact')
  getDeleteImpact(@Param('id', ParseIntPipe) id: number) {
    return this.tournamentsService.getDeleteImpact(id);
  }

  @RequirePermissions('tournaments:update')
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateTournamentDto: UpdateTournamentDto,
    @CurrentUser() user: AuthUserDto,
  ) {
    return this.tournamentsService.update(id, updateTournamentDto, user);
  }

  @RequirePermissions('tournaments:delete')
  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: DeleteTournamentQueryDto,
  ) {
    return this.tournamentsService.remove(id, query?.paymentHandling);
  }
}
