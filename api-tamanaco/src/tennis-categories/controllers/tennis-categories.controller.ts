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
import { TennisCategoriesService } from '../services/tennis-categories.service';
import { CreateTennisCategoryDto } from '../dto/create-tennis-category.dto';
import { UpdateTennisCategoryDto } from '../dto/update-tennis-category.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';

@Controller('tennis-categories')
export class TennisCategoriesController {
  constructor(private readonly tennisCategoriesService: TennisCategoriesService) {}

  @RequirePermissions('categories:create')
  @Post()
  async create(@Body() createTennisCategoryDto: CreateTennisCategoryDto) {
    return this.tennisCategoriesService.create(createTennisCategoryDto);
  }

  @RequirePermissions('categories:read')
  @Get()
  async findAll(
    @Query('rankingKey', new ParseIntPipe({ optional: true })) rankingKey?: number,
  ) {
    return this.tennisCategoriesService.findAll(rankingKey);
  }

  @RequirePermissions('categories:read')
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.tennisCategoriesService.findOne(id);
  }

  @RequirePermissions('categories:update')
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateTennisCategoryDto: UpdateTennisCategoryDto,
  ) {
    return this.tennisCategoriesService.update(id, updateTennisCategoryDto);
  }

  @RequirePermissions('categories:delete')
  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    return this.tennisCategoriesService.remove(id);
  }
}
