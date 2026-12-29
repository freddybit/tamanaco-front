import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { PresignUploadDto } from '../dto/presign-upload.dto';
import { CleanupOrphansDto } from '../dto/cleanup-orphans.dto';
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

  @RequirePermissions('storage:cleanup')
  @Post('cleanup-orphans')
  @HttpCode(HttpStatus.OK)
  cleanupOrphans(@Body() dto: CleanupOrphansDto) {
    return this.storageService.cleanupOrphans(dto);
  }
}
