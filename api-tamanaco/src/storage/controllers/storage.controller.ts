import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { PresignUploadDto } from '../dto/presign-upload.dto';
import { CleanupOrphansDto } from '../dto/cleanup-orphans.dto';
import { GetMediaQueryDto } from '../dto/get-media-query.dto';
import { StorageService } from '../services/storage.service';

@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @RequirePermissions('storage:upload')
  @Post('presign-upload')
  presignUpload(
    @Body() dto: PresignUploadDto,
    @CurrentUser() user?: AuthUserDto,
  ) {
    return this.storageService.presignUpload(dto, user);
  }

  @Get('media')
  async getMedia(
    @Query() query: GetMediaQueryDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const { buffer, contentType } = await this.storageService.getConfirmedObject(
      query.key,
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  }

  @RequirePermissions('storage:cleanup')
  @Post('cleanup-orphans')
  @HttpCode(HttpStatus.OK)
  cleanupOrphans(@Body() dto: CleanupOrphansDto) {
    return this.storageService.cleanupOrphans(dto);
  }
}
