import type { AuthPlayerSummary } from './auth.model';

export interface AccountProfile {
  profileKey: number;
  email: string;
  playerKey: number | null;
  displayName: string;
  profileCreationDate: string;
  roles: string[];
  permissions: string[];
  player: AuthPlayerSummary | null;
}

export interface RolePermissionSummary {
  permissionKey: number;
  module: string;
  slug: string;
  description: string | null;
}

export interface RoleWithPermissions {
  roleKey: number;
  roleName: string;
  roleDescription: string | null;
  permissions: RolePermissionSummary[];
}

export interface UnlinkedPlayerEmail {
  emailKey: number;
  address: string;
}

export interface UnlinkedPlayerIdentityDoc {
  type: string;
  docNumber: string;
}

export interface UnlinkedPlayer {
  playerKey: number;
  firstName: string;
  firstLastname: string;
  fullName: string;
  identityDocument: UnlinkedPlayerIdentityDoc | null;
  emails: UnlinkedPlayerEmail[];
}

export interface CreateProfilePayload {
  email?: string;
  password: string;
  playerKey?: number | null;
  roleNames?: string[];
}

export interface UpdateProfileRolesPayload {
  roleNames: string[];
}

export interface UpdateProfileEmailPayload {
  email: string;
}

export interface ResetProfilePasswordPayload {
  password: string;
}

export interface ResetPasswordResponse {
  message: string;
  profileKey: number;
}

export interface DeleteAccountResponse {
  message: string;
  profileKey: number;
  preservedPlayerKey: number | null;
}
