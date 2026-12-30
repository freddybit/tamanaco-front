import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateMyEmailDto {
  @IsString()
  @MinLength(1, { message: 'La contraseña actual es obligatoria' })
  @MaxLength(72, { message: 'La contraseña no puede exceder 72 caracteres' })
  currentPassword!: string;

  @IsEmail({}, { message: 'Ingresa un correo electrónico válido' })
  @MaxLength(255, { message: 'El correo no puede exceder 255 caracteres' })
  newEmail!: string;
}
