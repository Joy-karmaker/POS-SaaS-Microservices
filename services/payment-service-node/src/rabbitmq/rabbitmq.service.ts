import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';

const RECONNECT_DELAY_MS = 5000;

@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqService.name);
  private connection: any;
  private channel: any;
  private connecting: Promise<void> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isShuttingDown = false;
  private readonly exchange = process.env.RABBITMQ_EXCHANGE || 'pos.events';
  private readonly exchangeType = process.env.RABBITMQ_EXCHANGE_TYPE || 'topic';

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

      connection.on('error', (err: Error) => this.logger.warn(`RabbitMQ connection error: ${err.message}`));
      connection.on('close', () => this.markDisconnected(connection));
      channel.on('error', (err: Error) => this.logger.warn(`RabbitMQ channel error: ${err.message}`));
      channel.on('close', () => this.markDisconnected(connection));

      this.connection = connection;
      this.channel = channel;
      this.logger.log(`Connected to RabbitMQ (exchange ${this.exchange})`);
    } catch (err: any) {
      try {
        await channel?.close();
      } catch {}
      try {
        await connection?.close();
      } catch {}

      this.logger.warn(`RabbitMQ connection failed: ${err.message}. Retrying shortly.`);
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

  async publish(routingKey: string, message: any): Promise<boolean> {
    await this.connect();
    if (!this.channel) {
      this.logger.warn(`RabbitMQ channel unavailable; retaining ${routingKey} in the outbox`);
      return false;
    }

    try {
      return this.channel.publish(this.exchange, routingKey, Buffer.from(JSON.stringify(message)), { persistent: true });
    } catch (err: any) {
      this.logger.warn(`RabbitMQ publish failed: ${err.message}`);
      this.markDisconnected(this.connection);
      return false;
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
