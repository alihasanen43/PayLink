import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity({ name: 'service' })
@Unique('UQ_service_type', ['serviceType'])
export class Service {
  @PrimaryGeneratedColumn('uuid', { name: 'service_id' })
  serviceId!: string;

  @Column({ name: 'service_name', type: 'varchar', length: 255 })
  serviceName!: string;

  @Column({ name: 'service_type', type: 'varchar', length: 50 })
  serviceType!: string;

  @Column({ name: 'service_status', type: 'varchar', length: 30 })
  serviceStatus!: string;
}