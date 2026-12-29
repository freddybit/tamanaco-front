import { IsIn, IsOptional } from 'class-validator';

export type TournamentPaymentHandling =
  | 'KEEP_CREDIT'
  | 'REVERSE_APPLIED_PAYMENTS';

export class DeleteTournamentQueryDto {
  @IsOptional()
  @IsIn(['KEEP_CREDIT', 'REVERSE_APPLIED_PAYMENTS'])
  paymentHandling?: TournamentPaymentHandling;
}
