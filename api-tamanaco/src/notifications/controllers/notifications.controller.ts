import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { RegisterDeviceTokenDto } from '../dto/register-device-token.dto';
import { NotificationsService } from '../services/notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('devices')
  @HttpCode(200)
  registerDevice(
    @CurrentUser() user: AuthUserDto | undefined,
    @Body() dto: RegisterDeviceTokenDto,
  ) {
    if (!user) {
      throw new UnauthorizedException('Token de autenticación requerido');
    }
    return this.notificationsService.registerDevice(user, dto);
  }

  @Delete('devices/:token')
  @HttpCode(200)
  unregisterDevice(
    @CurrentUser() user: AuthUserDto | undefined,
    @Param('token') token: string,
  ) {
    if (!user) {
      throw new UnauthorizedException('Token de autenticación requerido');
    }
    return this.notificationsService.unregisterDevice(user, token);
  }
}
