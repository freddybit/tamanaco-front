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
} from '@nestjs/common';
import { TournamentsService } from '../services/tournaments.service';
import { TournamentsSelfService } from '../services/tournaments-self.service';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { UpdateTournamentDto } from '../dto/update-tournament.dto';
import { TournamentsQueryDto } from '../dto/tournaments-query.dto';
import { DeleteTournamentQueryDto } from '../dto/delete-tournament-query.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

@Controller('tournaments')
export class TournamentsController {
  constructor(
    private readonly tournamentsService: TournamentsService,
    private readonly tournamentsSelfService: TournamentsSelfService,
  ) {}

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
