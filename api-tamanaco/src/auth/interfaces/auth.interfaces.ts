export interface AuthPlayerSummary {
  profileKey: number;
  firstName: string;
  firstLastname: string;
}

export interface AuthUserDto {
  profileKey: number;
  email: string;
  playerKey: number | null;
  displayName: string;
  roles: string[];
  permissions: string[];
  player: AuthPlayerSummary | null;
}

export interface LoginResponseDto {
  accessToken: string;
  expiresIn: string;
  user: AuthUserDto;
}

export interface JwtPayload {
  sub: number;
  email: string;
  playerKey: number | null;
  roles: string[];
  permissions: string[];
}

export interface AccountProfileDto {
  profileKey: number;
  email: string;
  playerKey: number | null;
  displayName: string;
  profileCreationDate: Date;
  roles: string[];
  permissions: string[];
  player: AuthPlayerSummary | null;
}

export interface RolePermissionSummaryDto {
  permissionKey: number;
  module: string;
  slug: string;
  description: string | null;
}

export interface RoleWithPermissionsDto {
  roleKey: number;
  roleName: string;
  roleDescription: string | null;
  permissions: RolePermissionSummaryDto[];
}

export interface UnlinkedPlayerEmailDto {
  emailKey: number;
  address: string;
}

export interface UnlinkedPlayerIdentityDocDto {
  type: string;
  docNumber: string;
}

export interface UnlinkedPlayerDto {
  playerKey: number;
  firstName: string;
  firstLastname: string;
  fullName: string;
  identityDocument: UnlinkedPlayerIdentityDocDto | null;
  emails: UnlinkedPlayerEmailDto[];
}

export interface ResetPasswordResponseDto {
  message: string;
  profileKey: number;
}

export interface DeleteAccountResponseDto {
  message: string;
  profileKey: number;
  preservedPlayerKey: number | null;
}
