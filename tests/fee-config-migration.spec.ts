import { QueryRunner } from 'typeorm';
import { CreateFeeConfigurationTables1797521000000 } from '../src/database/migrations/1797521000000-create-fee-configuration-tables';

describe('CreateFeeConfigurationTables1797521000000', () => {
  it('refuses to add required fee references to existing unmapped payments', async () => {
    const query = jest.fn().mockResolvedValue([{ payment_count: 2 }]);
    const queryRunner = { query } as unknown as QueryRunner;
    const migration = new CreateFeeConfigurationTables1797521000000();

    await expect(migration.up(queryRunner)).rejects.toThrow(
      'Cannot add required fee references to existing payments',
    );
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('refuses to drop biller and service configuration records', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ payment_count: 0 }])
      .mockResolvedValueOnce([
        {
          has_billers: true,
          has_services: false,
          has_biller_services: false,
          has_fee_rules: false,
          has_promotions: false,
        },
      ]);
    const queryRunner = { query } as unknown as QueryRunner;
    const migration = new CreateFeeConfigurationTables1797521000000();

    await expect(migration.down(queryRunner)).rejects.toThrow(
      'Cannot remove fee configuration while payments or biller/service configuration records exist',
    );
    expect(query).toHaveBeenCalledTimes(2);
  });
});
