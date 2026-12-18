import {
  Check,
  Column,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

import { JoinColumn, ManyToOne } from 'typeorm';
import { Biller } from './biller.entity';
import { Service } from './service.entity';

@Entity({ name: 'biller_service' })
@Unique('UQ_biller_service_pair', ['billerId', 'serviceId'])
@Check(
  'CHK_biller_service_amount_range',
  '"minimum_amount" >= 0 AND "maximum_amount" > 0 AND "maximum_amount" >= "minimum_amount"',
)
export class BillerService {
  @PrimaryGeneratedColumn('uuid', {
    name: 'biller_service_id',
  })
  billerServiceId!: string;

  @Column({ name: 'biller_id', type: 'uuid' })
  billerId!: string;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId!: string;

  @Column({
    name: 'external_service_code',
    type: 'varchar',
    length: 255,
  })
  externalServiceCode!: string;

  @Column({
    name: 'supports_inquiry',
    type: 'boolean',
    default: false,
  })
  supportsInquiry!: boolean;

  @Column({
    name: 'minimum_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
  })
  minimumAmount!: number;

  @Column({
    name: 'maximum_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
  })
  maximumAmount!: number;

  @Column({ name: 'service_status', type: 'varchar', length: 30 })
  serviceStatus!: string;

  @ManyToOne(() => Biller, { nullable: false })
  @JoinColumn({ name: 'biller_id' })
  biller!: Biller;

  @ManyToOne(() => Service, { nullable: false })
  @JoinColumn({ name: 'service_id' })
  service!: Service;
}