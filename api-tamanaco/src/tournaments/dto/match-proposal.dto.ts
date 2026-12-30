import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { RecordMatchResultDto, SetScoreInputDto } from './match-result.dto';

export class CreateMatchProposalDto {
  @IsIn(['COMPLETED', 'WALKOVER', 'RETIRED'])
  status!: 'COMPLETED' | 'WALKOVER' | 'RETIRED';

  @IsOptional()
  @Type(() => Number)
  @IsIn([1, 2])
  winnerSlot?: 1 | 2;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SetScoreInputDto)
  sets?: SetScoreInputDto[];
}

export class DisputeMatchProposalDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Debes indicar el motivo del rechazo o discrepancia.' })
  @MaxLength(500)
  disputeReason!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => RecordMatchResultDto)
  counterResult?: RecordMatchResultDto;
}

export class ResolveDisputeDto {
  @IsIn(['ACCEPT_PROPOSER', 'ACCEPT_COUNTER', 'CUSTOM'])
  mode!: 'ACCEPT_PROPOSER' | 'ACCEPT_COUNTER' | 'CUSTOM';

  @IsOptional()
  @ValidateNested()
  @Type(() => RecordMatchResultDto)
  customResult?: RecordMatchResultDto;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}

export class DisputesQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includeResolved?: boolean;
}
