import { Logger } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RedisService } from '../redis/redis.service';

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/',
})
export class TasksGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(TasksGateway.name);

  constructor(private redisService: RedisService) {}

  /**
   * Called once the gateway is initialised.
   * Subscribe to the Redis "task-events" channel and forward every message
   * to all connected Socket.io clients as a "task-update" event.
   *
   * Why Redis Pub/Sub here?
   * In a horizontally-scaled deployment each app instance has its own
   * in-process Socket.io server. Routing through Redis ensures that an
   * event published by any instance (e.g. during a POST /tasks) reaches
   * every connected client regardless of which instance they are connected to.
   */
  async afterInit() {
    await this.redisService.subscribe('task-events', (message: string) => {
      try {
        const payload = JSON.parse(message);
        this.server.emit('task-update', payload);
        this.logger.debug(`Broadcasted: ${payload.event}`);
      } catch {
        this.logger.error('Failed to parse task event from Redis');
      }
    });
    this.logger.log('TasksGateway initialised — subscribed to task-events');
  }

  handleConnection(client: Socket) {
    this.logger.debug(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client disconnected: ${client.id}`);
  }
}
