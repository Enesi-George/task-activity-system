import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { QueryTaskDto } from './dto/query-task.dto';

const TASKS_CACHE_PREFIX = 'tasks:list';
const CACHE_TTL = 60; // seconds

// Prisma inferred type for a task row joined with its owner
type TaskWithUser = Prisma.TaskGetPayload<{
  include: { createdBy: { select: { id: true; email: true } } };
}>;

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  async create(dto: CreateTaskDto, userId: string): Promise<TaskWithUser> {
    const task = await this.prisma.task.create({
      data: {
        title: dto.title,
        description: dto.description,
        status: dto.status,
        userId,
      },
      include: { createdBy: { select: { id: true, email: true } } },
    });

    // Invalidate all task list cache entries
    await this.redis.delByPattern(`${TASKS_CACHE_PREFIX}:*`);

    // Publish event for real-time broadcast via Pub/Sub
    await this.redis.publish(
      'task-events',
      JSON.stringify({ event: 'task.created', data: task }),
    );

    this.logger.log(`Task created: ${task.id}`);
    return task;
  }

  async findAll(query: QueryTaskDto): Promise<{ data: TaskWithUser[]; meta: object }> {
    const { page = 1, limit = 10, status } = query;
    const cacheKey = `${TASKS_CACHE_PREFIX}:page=${page}:limit=${limit}:status=${status ?? 'all'}`;

    // Try cache first
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT: ${cacheKey}`);
      return JSON.parse(cached);
    }

    const skip = (page - 1) * limit;
    const where = status ? { status } : {};

    const [tasks, total] = await this.prisma.$transaction([
      this.prisma.task.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { createdBy: { select: { id: true, email: true } } },
      }),
      this.prisma.task.count({ where }),
    ]);

    const result = {
      data: tasks,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };

    // Store in cache
    await this.redis.set(cacheKey, JSON.stringify(result), CACHE_TTL);
    this.logger.debug(`Cache MISS — stored: ${cacheKey}`);

    return result;
  }

  async update(id: string, dto: UpdateTaskDto): Promise<TaskWithUser> {
    const existing = await this.prisma.task.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Task with id "${id}" not found`);
    }

    const task = await this.prisma.task.update({
      where: { id },
      data: dto,
      include: { createdBy: { select: { id: true, email: true } } },
    });

    // Invalidate all task list cache entries
    await this.redis.delByPattern(`${TASKS_CACHE_PREFIX}:*`);

    // Publish event for real-time broadcast
    await this.redis.publish(
      'task-events',
      JSON.stringify({ event: 'task.updated', data: task }),
    );

    this.logger.log(`Task updated: ${task.id} — status: ${task.status}`);
    return task;
  }
}
