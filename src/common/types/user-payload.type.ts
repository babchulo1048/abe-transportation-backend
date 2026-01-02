import { UserRole } from '@prisma/client';

export type UserPayload = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  sessionId?: string;
};
