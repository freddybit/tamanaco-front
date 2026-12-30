import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import {
  ManualTiebreakDto,
  PromoteStageDto,
  RecordMatchResultDto,
  UpdateMatchStatusDto,
} from '../dto/match-result.dto';
import { GlobalStandingsQueryDto } from '../dto/global-standings-query.dto';
import { EmptyExportQueryDto } from '../dto/empty-export-query.dto';
import { MatchesService } from '../services/matches.service';
import { StandingsService } from '../services/standings.service';
import { ProgressionService } from '../services/progression.service';
import { TournamentsPdfExportService } from '../services/tournaments-pdf-export.service';

@Controller('tournaments/:tourKey')
export class MatchesController {
  constructor(
    private readonly matchesService: MatchesService,
    private readonly standingsService: StandingsService,
    private readonly progressionService: ProgressionService,
    private readonly tournamentsPdfExportService: TournamentsPdfExportService,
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

  @RequirePermissions('tournaments:read')
  @Get('global-standings')
  getGlobalStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Query() query: GlobalStandingsQueryDto,
  ) {
    return this.standingsService.getGlobalStandings(tourKey, {
      stageKey: query.stageKey,
      normalizeByPlayed: query.normalizeByPlayed,
    });
  }

  @RequirePermissions('tournaments:read')
  @Get('participants/:parKey/stats')
  getParticipantStats(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('parKey', ParseIntPipe) parKey: number,
  ) {
    return this.standingsService.getParticipantTournamentStats(tourKey, parKey);
  }

  @RequirePermissions('tournaments:read')
  @Get('global-standings/export')
  async exportGlobalStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Query() query: GlobalStandingsQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const result = await this.tournamentsPdfExportService.exportGlobalStandingsPdf(
      tourKey,
      {
        stageKey: query.stageKey,
        normalizeByPlayed: query.normalizeByPlayed,
      },
    );
    this.sendPdfResponse(res, result);
  }

  @RequirePermissions('matches:update')
  @Put('matches/:matchKey/result')
  recordResult(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('matchKey', ParseIntPipe) matchKey: number,
    @Body() dto: RecordMatchResultDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.matchesService.recordResult(tourKey, matchKey, dto, user);
  }

  @RequirePermissions('matches:update')
  @Patch('matches/:matchKey/status')
  updateStatus(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('matchKey', ParseIntPipe) matchKey: number,
    @Body() dto: UpdateMatchStatusDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.matchesService.updateStatus(tourKey, matchKey, dto, user);
  }

  @RequirePermissions('tournaments:read')
  @Get('stages/:stageKey/standings')
  getStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
  ) {
    return this.standingsService.getStageStandings(tourKey, stageKey);
  }

  @RequirePermissions('tournaments:read')
  @Get('stages/:stageKey/standings/export')
  async exportStageStandings(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Query() _query: EmptyExportQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const result = await this.tournamentsPdfExportService.exportStageStandingsPdf(
      tourKey,
      stageKey,
    );
    this.sendPdfResponse(res, result);
  }

  @RequirePermissions('tournaments:read')
  @Get('stages/:stageKey/bracket/export')
  async exportBracket(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Query() _query: EmptyExportQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const result = await this.tournamentsPdfExportService.exportBracketPdf(
      tourKey,
      stageKey,
    );
    this.sendPdfResponse(res, result);
  }

  @RequirePermissions('tournaments:update')
  @Patch('stages/:stageKey/manual-tiebreak')
  setManualTiebreak(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: ManualTiebreakDto,
  ) {
    return this.standingsService.setManualTiebreak(tourKey, stageKey, dto);
  }

  @RequirePermissions('tournaments:update')
  @Post('stages/:stageKey/promote')
  promote(
    @Param('tourKey', ParseIntPipe) tourKey: number,
    @Param('stageKey', ParseIntPipe) stageKey: number,
    @Body() dto: PromoteStageDto,
  ) {
    return this.progressionService.promoteStage(
      tourKey,
      stageKey,
      dto.targetStageKey,
      Boolean(dto.autoGenerate),
    );
  }
}
