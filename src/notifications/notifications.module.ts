import { Module } from '@nestjs/common';
import { NotificationHandler } from './notification.handler';
import { NotificationProvider } from './notification.provider';
import { NotificationsController } from './notifications.controller';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationHandler, NotificationProvider],
  exports: [NotificationHandler],
})
export class NotificationsModule {}
