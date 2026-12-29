import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CleanupOrphansDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit debe ser un entero' })
  @Min(1, { message: 'limit debe ser al menos 1' })
  @Max(500, { message: 'limit no puede exceder 500' })
  limit?: number;

  @IsOptional()
  @IsBoolean({ message: 'dryRun debe ser booleano' })
  dryRun?: boolean;
}
