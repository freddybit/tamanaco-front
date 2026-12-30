import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from '../services/auth.service';
import { LoginDto } from '../dto/login.dto';
import { UpdateMyEmailDto } from '../dto/update-my-email.dto';
import { UpdateMyPasswordDto } from '../dto/update-my-password.dto';
import { Public } from '../decorators/public.decorator';
import { CurrentUser } from '../decorators/current-user.decorator';
import type { AuthUserDto, LoginResponseDto } from '../interfaces/auth.interfaces';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({
    default: {
      ttl: 60_000,
      limit: Number(process.env.THROTTLE_LOGIN_LIMIT) || 8,
    },
  })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto): Promise<LoginResponseDto> {
    return this.authService.login(dto);
  }

  @Get('me')
  async getMe(@CurrentUser() user?: AuthUserDto): Promise<AuthUserDto> {
    if (!user) {
      throw new UnauthorizedException('Sesión no autenticada');
    }
    return this.authService.getMe(user.profileKey);
  }

  @Throttle({
    default: {
      ttl: 60_000,
      limit: Number(process.env.THROTTLE_LOGIN_LIMIT) || 8,
    },
  })
  @Patch('me/email')
  async updateMyEmail(
    @Body() dto: UpdateMyEmailDto,
    @CurrentUser() user?: AuthUserDto,
  ): Promise<LoginResponseDto> {
    if (!user) {
      throw new UnauthorizedException('Sesión no autenticada');
    }
    return this.authService.updateMyEmail(user.profileKey, dto);
  }

  @Throttle({
    default: {
      ttl: 60_000,
      limit: Number(process.env.THROTTLE_LOGIN_LIMIT) || 8,
    },
  })
  @Patch('me/password')
  async updateMyPassword(
    @Body() dto: UpdateMyPasswordDto,
    @CurrentUser() user?: AuthUserDto,
  ): Promise<{ updated: true }> {
    if (!user) {
      throw new UnauthorizedException('Sesión no autenticada');
    }
    return this.authService.updateMyPassword(user.profileKey, dto);
  }
}
