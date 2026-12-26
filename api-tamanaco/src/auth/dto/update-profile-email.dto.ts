import { IsEmail, MaxLength } from 'class-validator';

export class UpdateProfileEmailDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
}
