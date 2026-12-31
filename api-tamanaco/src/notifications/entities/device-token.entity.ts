import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Profile } from '../../shared/entities/profile.entity';

export type DevicePlatform = 'ANDROID' | 'IOS' | 'WEB';

@Entity('device_tokens')
@Unique('device_tokens_token_uq', ['token'])
@Check(
  'device_tokens_platform_check',
  "platform IN ('ANDROID', 'IOS', 'WEB')",
)
@Index('idx_device_tokens_user_active', ['userKey'], {
  where: '"is_active" = TRUE',
})
export class DeviceToken {
  @PrimaryGeneratedColumn({ name: 'device_token_key', type: 'bigint' })
  deviceTokenKey!: string;

  @Column({ name: 'user_key', type: 'int' })
  userKey!: number;

  @Column({ name: 'token', type: 'text' })
  token!: string;

  @Column({ name: 'platform', type: 'varchar', length: 16 })
  platform!: DevicePlatform;

  @Column({ name: 'device_name', type: 'varchar', length: 120, nullable: true })
  deviceName!: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({
    name: 'last_seen_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  lastSeenAt!: Date;

  @Column({
    name: 'created_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt!: Date;

  @Column({
    name: 'updated_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt!: Date;

  @ManyToOne(() => Profile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_key', referencedColumnName: 'profileKey' })
  profile?: Profile;

  constructor(partial?: Partial<DeviceToken>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
