import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';
import { TenantConnectionService } from '../tenant/tenant-connection.service';
import { RestockService } from './restock.service';

const RECONNECT_DELAY_MS = 5000;

@Injectable()
export class RestockPaymentConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RestockPaymentConsumer.name);
  private connection: any;
  private channel: any;
  private connecting: Promise<void> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isShuttingDown = false;
  private readonly exchange = process.env.RABBITMQ_EXCHANGE || 'pos.events';
  private readonly exchangeType = process.env.RABBITMQ_EXCHANGE_TYPE || 'topic';
  private readonly dlx = process.env.RABBITMQ_DLX || 'pos.events.dlx';
  private readonly queue = process.env.RABBITMQ_QUEUE_RESTOCK_PAID_CATALOG || 'catalog.restock.paid';
  private readonly routingKey = process.env.RABBITMQ_ROUTING_RESTOCK_PAID || 'restock.paid';
  private readonly consumer = 'catalog.restock.paid';

  constructor(
    private readonly tenant: TenantConnectionService,
    private readonly restockService: RestockService,
  ) {}

  onModuleInit() {
    void this.connect();
  }

  private async connect(): Promise<void> {
    if (this.isShuttingDown || this.channel) return;
    if (this.connecting) return this.connecting;
    this.connecting = this.openConnection().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private async openConnection(): Promise<void> {
    let connection: any;
    let channel: any;
    try {
      const url = `amqp://${process.env.RABBITMQ_USER}:${process.env.RABBITMQ_PASSWORD}@${process.env.RABBITMQ_HOST}:${process.env.RABBITMQ_PORT}/${process.env.RABBITMQ_VHOST || ''}`;
      connection = await amqp.connect(url);
      channel = await connection.createChannel();
      await channel.assertExchange(this.exchange, this.exchangeType, { durable: true });
      await channel.assertExchange(this.dlx, 'topic', { durable: true });
      await channel.assertQueue(this.queue, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': this.dlx,
          'x-dead-letter-routing-key': `${this.queue}.dlq`,
        },
      });
      await channel.bindQueue(this.queue, this.exchange, this.routingKey);
      await channel.consume(this.queue, (msg: any) => this.handle(msg, channel), { noAck: false });

      connection.on('error', (err: Error) => this.logger.warn(`RabbitMQ connection error: ${err.message}`));
      connection.on('close', () => this.markDisconnected(connection));
      channel.on('error', (err: Error) => this.logger.warn(`RabbitMQ channel error: ${err.message}`));
      channel.on('close', () => this.markDisconnected(connection));
      this.connection = connection;
      this.channel = channel;
      this.logger.log(`Consuming ${this.routingKey} on queue ${this.queue}`);
    } catch (err: any) {
      try {
        await channel?.close();
      } catch {}
      try {
        await connection?.close();
      } catch {}
      this.logger.warn(`Restock payment consumer connection failed: ${err.message}. Retrying shortly.`);
      this.scheduleReconnect();
    }
  }

  private markDisconnected(connection: any) {
    if (this.connection !== connection) return;
    this.connection = null;
    this.channel = null;
    this.scheduleReconnect();
  }

  private scheduleReconnect() {
    if (this.isShuttingDown || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, RECONNECT_DELAY_MS);
  }

  private async handle(msg: any, channel: any) {
    if (!msg) return;
    let payload: any;
    try {
      payload = JSON.parse(msg.content.toString());
    } catch {
      channel.nack(msg, false, false);
      return;
    }

    try {
      if (await this.tenant.isProcessed(this.consumer, payload.event_id)) {
        channel.ack(msg);
        return;
      }
      const restockOrderId = Number(payload.restock_order_id);
      if (restockOrderId && payload.tenant_id) {
        await this.restockService.markPaid(payload.tenant_id, restockOrderId, {
          payment_id: payload.payment_id,
          gateway: payload.gateway,
          amount: payload.amount,
        });
        this.logger.log(`Restock Order #${restockOrderId} marked PAID from event ${payload.event_id}`);
      }
      await this.tenant.markProcessed(this.consumer, payload.event_id);
      channel.ack(msg);
    } catch (err: any) {
      this.logger.error(`Failed to handle restock.paid event ${payload.event_id}: ${err.message}`);
      channel.nack(msg, false, false);
    }
  }

  async onModuleDestroy() {
    this.isShuttingDown = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    try {
      await this.channel?.close();
    } catch {}
    try {
      await this.connection?.close();
    } catch {}
  }
}
