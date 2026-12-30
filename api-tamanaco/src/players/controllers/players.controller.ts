import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
  ForbiddenException,
  Query,
} from '@nestjs/common';
import { PlayersService } from '../services/players.service';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { UpdateMyPlayerProfileDto } from '../dto/update-my-player-profile.dto';
import { DeactivateMyProfileDto } from '../dto/deactivate-my-profile.dto';
import { DirectoryQueryDto } from '../dto/directory-query.dto';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  @RequirePermissions('players:create')
  @Post()
  create(
    @Body() createPlayerDto: CreatePlayerDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.playersService.create(createPlayerDto, user);
  }

  @RequirePermissions('players:read')
  @Get()
  findAll() {
    return this.playersService.findAll();
  }

  @RequirePermissions('players:read')
  @Get('details')
  findAllWithRelations() {
    return this.playersService.findAllWithRelations();
  }

  // Self-service & public sports directory routes MUST remain BEFORE ':id'
  @RequirePermissions('players:read_self')
  @Get('me')
  getMyProfile(@CurrentUser() user?: AuthUserDto) {
    return this.playersService.getMyProfile(user);
  }

  @RequirePermissions('players:read_self')
  @Get('me/matches')
  getMyMatches(@CurrentUser() user?: AuthUserDto) {
    return this.playersService.getMyMatchHistory(user);
  }

  @RequirePermissions('players:update_self')
  @Patch('me')
  updateMyProfile(
    @Body() dto: UpdateMyPlayerProfileDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.playersService.updateMyProfile(user, dto);
  }

  @RequirePermissions('players:delete_self')
  @Delete('me')
  deactivateMyProfile(
    @Body() dto: DeactivateMyProfileDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.playersService.deactivateMyProfile(user, dto);
  }

  @RequireAnyPermission('players:read_directory', 'players:read')
  @Get('directory')
  listDirectory(@Query() query: DirectoryQueryDto) {
    return this.playersService.listDirectory(query);
  }

  @RequireAnyPermission('players:read_directory', 'players:read')
  @Get('directory/:id/matches')
  getDirectoryMatches(@Param('id', ParseIntPipe) id: number) {
    return this.playersService.getPlayerMatchHistory(id, { requireActive: true });
  }

  @RequireAnyPermission('players:read_directory', 'players:read')
  @Get('directory/:id')
  getDirectoryProfile(@Param('id', ParseIntPipe) id: number) {
    return this.playersService.getDirectoryProfile(id);
  }

  @RequireAnyPermission('players:read', 'players:read_self')
  @Get(':id/matches')
  getPlayerMatches(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUserDto,
  ) {
    if (
      user &&
      !user.permissions.includes('players:read') &&
      user.playerKey !== id
    ) {
      throw new ForbiddenException(
        'Solo puedes consultar tu propio historial de partidos.',
      );
    }
    return this.playersService.getPlayerMatchHistory(id, { requireActive: false });
  }

  @RequireAnyPermission('players:read', 'players:read_self')
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUserDto,
  ) {
    if (
      user &&
      !user.permissions.includes('players:read') &&
      user.playerKey !== id
    ) {
      throw new ForbiddenException(
        'Solo puedes consultar tu propia ficha de jugador.',
      );
    }
    return this.playersService.findById(id);
  }

  @RequirePermissions('players:update')
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updatePlayerDto: UpdatePlayerDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.playersService.update(id, updatePlayerDto, user);
  }

  @RequirePermissions('players:delete')
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.playersService.deleteById(id);
  }
}
