import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity({ name: 'biller' })
@Unique('UQ_biller_name', ['billerName'])
export class Biller {
  @PrimaryGeneratedColumn('uuid', { name: 'biller_id' })
  billerId!: string;

  @Column({ name: 'biller_name', type: 'varchar', length: 255 })
  billerName!: string;

  @Column({ name: 'protocol', type: 'varchar', length: 50 })
  protocol!: string;

  @Column({ name: 'message_format', type: 'varchar', length: 50 })
  messageFormat!: string;

  @Column({ name: 'integration_version', type: 'varchar', length: 50 })
  integrationVersion!: string;

  @Column({ name: 'biller_status', type: 'varchar', length: 30 })
  billerStatus!: string;
}