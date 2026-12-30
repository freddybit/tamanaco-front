import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CreateClubDto } from '../dto/create-club.dto';
import { ClubService } from '../services/club.service';
import {
  RequireAnyPermission,
  RequirePermissions,
} from '../../auth/decorators/require-permissions.decorator';

@Controller('clubs')
export class ClubController {
  constructor(private readonly clubService: ClubService) {}

  @RequirePermissions('accounts:manage')
  @Post()
  async create(@Body() createClubDto: CreateClubDto) {
    return await this.clubService.create(createClubDto);
  }

  @RequireAnyPermission('backoffice:access', 'players:update_self', 'players:read_directory')
  @Get()
  async findAll() {
    return await this.clubService.findAll();
  }

  @RequireAnyPermission('backoffice:access', 'players:update_self', 'players:read_directory')
  @Get(':clubKey')
  async findById(@Param('clubKey', ParseIntPipe) clubKey: number) {
    return await this.clubService.findById(clubKey);
  }
}
