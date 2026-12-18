import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { VerificationLevel } from './verification-level.entity';

export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  AGENT = 'AGENT',
}

@Entity({ name: 'user_account' })
export class UserAccount {
  @PrimaryGeneratedColumn('uuid', { name: 'user_id' })
  userId!: string;

  @Column({ name: 'verification_level_id', type: 'int' })
  verificationLevelId!: number;

  @ManyToOne(
    () => VerificationLevel,
    (verificationLevel) => verificationLevel.userAccounts,
    { nullable: false },
  )
  @JoinColumn({ name: 'verification_level_id' })
  verificationLevel!: VerificationLevel;

  @Column({ name: 'role', type: 'varchar', length: 20 })
  role!: UserRole;

  @Column({ name: 'full_name', type: 'varchar', length: 255 })
  fullName!: string;

  @Column({ name: 'email', type: 'varchar', length: 320, unique: true })
  email!: string;

  @Column({ name: 'phone', type: 'varchar', length: 32, unique: true })
  phone!: string;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    select: false,
  })
  passwordHash!: string;

  @Column({ name: 'account_status', type: 'varchar', length: 20 })
  accountStatus!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToOne(() => Wallet, (wallet) => wallet.owner)
  wallet?: Wallet;
}
