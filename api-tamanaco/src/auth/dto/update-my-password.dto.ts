import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateMyPasswordDto {
  @IsString()
  @MinLength(1, { message: 'La contraseña actual es obligatoria' })
  @MaxLength(72, { message: 'La contraseña no puede exceder 72 caracteres' })
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'La nueva contraseña debe tener al menos 8 caracteres' })
  @MaxLength(72, { message: 'La nueva contraseña no puede exceder 72 caracteres' })
  newPassword!: string;
}
