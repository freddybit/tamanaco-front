import { IsString, MaxLength, MinLength } from 'class-validator';

export class DeactivateMyProfileDto {
  @IsString()
  @MinLength(1, { message: 'Debes confirmar tu contraseña actual para dar de baja tu perfil' })
  @MaxLength(72, { message: 'La contraseña no puede exceder 72 caracteres' })
  currentPassword!: string;
}
