import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { UserAccount } from './user-account.entity';

export enum VerificationLevelName {
  BASIC = 'BASIC',
  VERIFIED = 'VERIFIED',
}

@Entity({ name: 'verification_level' })
export class VerificationLevel {
  @PrimaryGeneratedColumn({ name: 'verification_level_id', type: 'int' })
  verificationLevelId!: number;

  @Column({ name: 'level_name', type: 'varchar', length: 20, unique: true })
  levelName!: VerificationLevelName;

  @OneToMany(() => UserAccount, (userAccount) => userAccount.verificationLevel)
  userAccounts!: UserAccount[];
}
