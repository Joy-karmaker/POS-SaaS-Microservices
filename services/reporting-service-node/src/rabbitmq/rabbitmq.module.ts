import { Module } from '@nestjs/common';
import { RabbitMqConsumer } from './rabbitmq.consumer';
import { ReportsModule } from '../reports/reports.module';

@Module({
  imports: [ReportsModule],
  providers: [RabbitMqConsumer],
  exports: [RabbitMqConsumer],
})
export class RabbitMqModule {}

