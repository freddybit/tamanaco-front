import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class CreatePlayerClubDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  Player_profileKey!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  Club_clubKey!: number;
}
