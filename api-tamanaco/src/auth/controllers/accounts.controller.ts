import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { AccountsService } from '../services/accounts.service';
import { CreateProfileDto } from '../dto/create-profile.dto';
import { UpdateProfileRolesDto } from '../dto/update-profile-roles.dto';
import { UpdateProfileEmailDto } from '../dto/update-profile-email.dto';
import { ResetProfilePasswordDto } from '../dto/reset-profile-password.dto';
import { RequirePermissions } from '../decorators/require-permissions.decorator';
import type {
  AccountProfileDto,
  DeleteAccountResponseDto,
  ResetPasswordResponseDto,
  RoleWithPermissionsDto,
  UnlinkedPlayerDto,
} from '../interfaces/auth.interfaces';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @RequirePermissions('accounts:read')
  @Get('profiles')
  async listProfiles(): Promise<AccountProfileDto[]> {
    return this.accountsService.listProfiles();
  }

  @RequirePermissions('accounts:read')
  @Get('roles')
  async listRoles(): Promise<RoleWithPermissionsDto[]> {
    return this.accountsService.listRoles();
  }

  @RequirePermissions('accounts:read')
  @Get('unlinked-players')
  async listUnlinkedPlayers(): Promise<UnlinkedPlayerDto[]> {
    return this.accountsService.listUnlinkedPlayers();
  }

  @RequirePermissions('accounts:manage')
  @Post('profiles')
  async createProfile(@Body() dto: CreateProfileDto): Promise<AccountProfileDto> {
    return this.accountsService.createProfile(dto);
  }

  @RequirePermissions('accounts:manage')
  @Put('profiles/:profileKey/roles')
  async updateProfileRoles(
    @Param('profileKey', ParseIntPipe) profileKey: number,
    @Body() dto: UpdateProfileRolesDto,
  ): Promise<AccountProfileDto> {
    return this.accountsService.updateProfileRoles(profileKey, dto);
  }

  @RequirePermissions('accounts:manage')
  @Patch('profiles/:profileKey/email')
  async updateProfileEmail(
    @Param('profileKey', ParseIntPipe) profileKey: number,
    @Body() dto: UpdateProfileEmailDto,
  ): Promise<AccountProfileDto> {
    return this.accountsService.updateProfileEmail(profileKey, dto);
  }

  @RequirePermissions('accounts:manage')
  @Patch('profiles/:profileKey/password')
  async resetProfilePassword(
    @Param('profileKey', ParseIntPipe) profileKey: number,
    @Body() dto: ResetProfilePasswordDto,
  ): Promise<ResetPasswordResponseDto> {
    return this.accountsService.resetProfilePassword(profileKey, dto);
  }

  @RequirePermissions('accounts:manage')
  @Delete('profiles/:profileKey')
  async deleteProfile(
    @Param('profileKey', ParseIntPipe) profileKey: number,
  ): Promise<DeleteAccountResponseDto> {
    return this.accountsService.deleteProfile(profileKey);
  }
}
