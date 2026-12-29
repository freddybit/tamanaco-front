import { Type } from 'class-transformer';
import { IsDate, IsInt, Min } from 'class-validator';

export class CreateVerificationDto {
  @Type(() => Date)
  @IsDate()
  verificationDate!: Date;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  Player_profileKey!: number;
}
