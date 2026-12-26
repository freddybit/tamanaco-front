import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { RankingService } from '../services/ranking.service';
import { CreateRankingDto } from '../dto/create-ranking.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('ranking')
export class RankingController {
  constructor(private readonly rankingService: RankingService) {}

  @RequirePermissions('categories:create')
  @Post()
  async create(@Body() createRankingDto: CreateRankingDto) {
    return await this.rankingService.create(createRankingDto);
  }

  @RequirePermissions('categories:read')
  @Get()
  async findAll() {
    return this.rankingService.findAll();
  }

  @RequirePermissions('categories:read')
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.rankingService.findById(id);
  }

  @RequirePermissions('categories:delete')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.rankingService.delete(id);
  }
}
