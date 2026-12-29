import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Profile } from '../../shared/entities/profile.entity';

export type MediaPurpose =
  | 'player-photo'
  | 'club-logo'
  | 'tournament-cover'
  | 'tournament-logo'
  | 'tournament-banner'
  | 'tournament-sponsor';
export type MediaObjectStatus = 'PENDING' | 'CONFIRMED' | 'PENDING_DELETE';

@Entity('mediaobject')
@Unique('mediaobject_objectkey_uq', ['objectKey'])
@Check(
  'mediaobject_purpose_check',
  `purpose IN ('player-photo', 'club-logo', 'tournament-cover', 'tournament-logo', 'tournament-banner', 'tournament-sponsor')`,
)
@Check(
  'mediaobject_status_check',
  `status IN ('PENDING', 'CONFIRMED', 'PENDING_DELETE')`,
)
@Check('mediaobject_filesize_check', `filesize > 0`)
export class MediaObject {
  @PrimaryGeneratedColumn({ name: 'mediakey', type: 'int' })
  mediaKey!: number;

  @Column({ name: 'objectkey', type: 'varchar', length: 255 })
  objectKey!: string;

  @Column({ name: 'bucket', type: 'varchar', length: 100 })
  bucket!: string;

  @Column({ name: 'purpose', type: 'varchar', length: 50 })
  purpose!: MediaPurpose;

  @Column({
    name: 'contenttype',
    type: 'varchar',
    length: 50,
    default: 'image/webp',
  })
  contentType!: string;

  @Column({ name: 'filesize', type: 'int' })
  fileSize!: number;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 30,
    default: 'PENDING',
  })
  status!: MediaObjectStatus;

  @Column({ name: 'entitytype', type: 'varchar', length: 50, nullable: true })
  entityType!: string | null;

  @Column({ name: 'entitykey', type: 'int', nullable: true })
  entityKey!: number | null;

  @Column({ name: 'uploadedbyprofilekey', type: 'int', nullable: true })
  uploadedByProfileKey!: number | null;

  @Column({ name: 'expiresat', type: 'timestamp' })
  expiresAt!: Date;

  @Column({
    name: 'createdat',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;

  @Column({
    name: 'updatedat',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt!: Date;

  @Column({ name: 'deletedat', type: 'timestamp', nullable: true })
  deletedAt!: Date | null;

  @ManyToOne(() => Profile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'uploadedbyprofilekey' })
  uploadedByProfile?: Profile | null;

  constructor(partial?: Partial<MediaObject>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
