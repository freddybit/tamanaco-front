import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Match } from './match.entity';
import { Profile } from '../../shared/entities/profile.entity';
import type { SetScoreInputDto } from '../dto/match-result.dto';

export type MatchProposalResultStatus = 'COMPLETED' | 'WALKOVER' | 'RETIRED';
export type MatchProposalStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'CANCELLED'
  | 'RESOLVED_BY_ADMIN';
export type MatchProposalResolutionSource =
  | 'ACCEPT_PROPOSER'
  | 'ACCEPT_COUNTER'
  | 'CUSTOM'
  | 'DIRECT_OVERRIDE'
  | 'MATCH_CANCELLED';

@Entity('matchresultproposal')
@Check('MatchResultProposal_ProposerSlot_Check', 'proposerslot IN (1, 2)')
@Check(
  'MatchResultProposal_ProposedStatus_Check',
  "proposedstatus IN ('COMPLETED', 'WALKOVER', 'RETIRED')",
)
@Check(
  'MatchResultProposal_ProposedWinnerSlot_Check',
  'proposedwinnerslot IS NULL OR proposedwinnerslot IN (1, 2)',
)
@Check(
  'MatchResultProposal_Status_Check',
  "status IN ('PENDING_CONFIRMATION', 'CONFIRMED', 'DISPUTED', 'CANCELLED', 'RESOLVED_BY_ADMIN')",
)
@Check(
  'MatchResultProposal_DisputeReason_Check',
  "status <> 'DISPUTED' OR (disputereason IS NOT NULL AND length(btrim(disputereason)) > 0)",
)
@Check(
  'MatchResultProposal_CounterStatus_Check',
  "counterstatus IS NULL OR counterstatus IN ('COMPLETED', 'WALKOVER', 'RETIRED')",
)
@Check(
  'MatchResultProposal_CounterWinnerSlot_Check',
  'counterwinnerslot IS NULL OR counterwinnerslot IN (1, 2)',
)
@Check(
  'MatchResultProposal_ResolutionSource_Check',
  "resolutionsource IS NULL OR resolutionsource IN ('ACCEPT_PROPOSER', 'ACCEPT_COUNTER', 'CUSTOM', 'DIRECT_OVERRIDE', 'MATCH_CANCELLED')",
)
export class MatchResultProposal {
  @PrimaryGeneratedColumn({ name: 'proposalkey', type: 'int' })
  proposalKey!: number;

  @Column({ name: 'match_matchkey', type: 'int' })
  Match_matchKey!: number;

  @Column({ name: 'proposedbyprofilekey', type: 'int', nullable: true })
  proposedByProfileKey!: number | null;

  @Column({ name: 'proposerslot', type: 'smallint' })
  proposerSlot!: 1 | 2;

  @Column({ name: 'proposedstatus', type: 'varchar', length: 20 })
  proposedStatus!: MatchProposalResultStatus;

  @Column({ name: 'proposedwinnerslot', type: 'smallint', nullable: true })
  proposedWinnerSlot!: 1 | 2 | null;

  @Column({ name: 'proposedsets', type: 'jsonb', default: () => "'[]'::jsonb" })
  proposedSets!: SetScoreInputDto[];

  @Column({
    name: 'status',
    type: 'varchar',
    length: 30,
    default: 'PENDING_CONFIRMATION',
  })
  status!: MatchProposalStatus;

  @Column({ name: 'respondedbyprofilekey', type: 'int', nullable: true })
  respondedByProfileKey!: number | null;

  @Column({ name: 'respondedat', type: 'timestamp', nullable: true })
  respondedAt!: Date | null;

  @Column({ name: 'disputereason', type: 'text', nullable: true })
  disputeReason!: string | null;

  @Column({ name: 'counterstatus', type: 'varchar', length: 20, nullable: true })
  counterStatus!: MatchProposalResultStatus | null;

  @Column({ name: 'counterwinnerslot', type: 'smallint', nullable: true })
  counterWinnerSlot!: 1 | 2 | null;

  @Column({ name: 'countersets', type: 'jsonb', nullable: true })
  counterSets!: SetScoreInputDto[] | null;

  @Column({ name: 'resolvedbyprofilekey', type: 'int', nullable: true })
  resolvedByProfileKey!: number | null;

  @Column({ name: 'resolvedat', type: 'timestamp', nullable: true })
  resolvedAt!: Date | null;

  @Column({ name: 'resolutionsource', type: 'varchar', length: 30, nullable: true })
  resolutionSource!: MatchProposalResolutionSource | null;

  @Column({ name: 'adminnote', type: 'text', nullable: true })
  adminNote!: string | null;

  @Column({ name: 'createdat', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ name: 'updatedat', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;

  @ManyToOne(() => Match, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'match_matchkey' })
  match!: Match;

  @ManyToOne(() => Profile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'proposedbyprofilekey' })
  proposedByProfile?: Profile | null;

  @ManyToOne(() => Profile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'respondedbyprofilekey' })
  respondedByProfile?: Profile | null;

  @ManyToOne(() => Profile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolvedbyprofilekey' })
  resolvedByProfile?: Profile | null;

  constructor(partial?: Partial<MatchResultProposal>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
