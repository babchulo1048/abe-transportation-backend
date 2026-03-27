import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { ContactMessagesService } from './contact-messages.service';
import { CreateContactMessageDto } from './dto/create-contact-message.dto';
import { Public } from '../auth/guards/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

@Controller('contact-messages')
export class ContactMessagesController {
  constructor(private readonly service: ContactMessagesService) {}

  // PUBLIC — customer submits contact form
  @Post()
  @Public()
  create(@Body() dto: CreateContactMessageDto) {
    return this.service.create(dto);
  }

  // ADMIN — list all messages
  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  findAll(@Query('status') status?: string) {
    return this.service.findAll(status);
  }

  // ADMIN — unread count for notification bell
  @Get('unread-count')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  getUnreadCount() {
    return this.service.getUnreadCount();
  }

  // ADMIN — get single message
  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  // ADMIN — mark as read
  @Patch(':id/read')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  markAsRead(@Param('id') id: string) {
    return this.service.markAsRead(id);
  }

  // ADMIN — archive message
  @Patch(':id/archive')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  archive(@Param('id') id: string) {
    return this.service.archive(id);
  }

  // ADMIN — delete message
  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
