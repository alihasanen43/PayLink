import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'service_input_field' })
@Index(
  'IDX_service_input_field_biller_service_order',
  ['billerServiceId', 'displayOrder'],
)
export class ServiceInputField {
  @PrimaryGeneratedColumn('uuid', { name: 'input_field_id' })
  inputFieldId!: string;

  @Column({ name: 'biller_service_id', type: 'uuid' })
  billerServiceId!: string;

  @Column({ name: 'field_key', type: 'varchar', length: 100 })
  fieldKey!: string;

  @Column({ name: 'field_label', type: 'varchar', length: 255 })
  fieldLabel!: string;

  @Column({ name: 'data_type', type: 'varchar', length: 50 })
  dataType!: string;

  @Column({ name: 'is_required', type: 'boolean' })
  isRequired!: boolean;

  @Column({
    name: 'validation_rule',
    type: 'text',
    nullable: true,
  })
  validationRule!: string | null;

  @Column({ name: 'display_order', type: 'integer' })
  displayOrder!: number;
}