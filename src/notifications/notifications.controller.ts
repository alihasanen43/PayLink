import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly db: DataSource) {}

  @Get('customers/:customerId')
  @ApiOperation({ summary: 'List notification delivery results for a customer' })
  async list(@Param('customerId') customerId: string): Promise<unknown[]> {
    return this.db.query(
      `SELECT notification_id, channel, message, status, attempts, created_at
       FROM notification WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [customerId],
    );
  }
}
