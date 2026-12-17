import { ValueTransformer } from 'typeorm';
import Decimal from 'decimal.js';

export const decimalTransformer: ValueTransformer = {
  to(value: Decimal | null): string | null {
    return value === null ? null : value.toString();
  },
  from(value: string | null): Decimal | null {
    return value === null ? null : new Decimal(value);
  },
};
