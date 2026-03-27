import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateContactMessageDto } from './dto/create-contact-message.dto';

@Injectable()
export class ContactMessagesService {
  private readonly logger = new Logger(ContactMessagesService.name);

  constructor(private prisma: PrismaService) {}

  // --- PUBLIC: Customer submits contact form ---
  async create(dto: CreateContactMessageDto) {
    const message = await this.prisma.contactMessage.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        message: dto.message,
      },
    });

    this.logger.log(`New contact message from ${dto.name} (${dto.email})`);

    return { success: true, id: message.id };
  }

  // --- ADMIN: Get all messages ---
  async findAll(status?: string) {
    const where = status ? { status: status as any } : {};

    return this.prisma.contactMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  // --- ADMIN: Get single message ---
  async findOne(id: string) {
    const message = await this.prisma.contactMessage.findUnique({
      where: { id },
    });

    if (!message) {
      throw new NotFoundException('Contact message not found');
    }

    return message;
  }

  // --- ADMIN: Get unread count (for notification bell) ---
  async getUnreadCount() {
    const count = await this.prisma.contactMessage.count({
      where: { status: 'UNREAD' },
    });

    return { unreadCount: count };
  }

  // --- ADMIN: Mark as read ---
  async markAsRead(id: string) {
    const message = await this.findOne(id);

    if (message.status === 'UNREAD') {
      return this.prisma.contactMessage.update({
        where: { id },
        data: { status: 'READ' },
      });
    }

    return message;
  }

  // --- ADMIN: Archive message ---
  async archive(id: string) {
    await this.findOne(id);

    return this.prisma.contactMessage.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  // --- ADMIN: Delete message ---
  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.contactMessage.delete({
      where: { id },
    });
  }
}
