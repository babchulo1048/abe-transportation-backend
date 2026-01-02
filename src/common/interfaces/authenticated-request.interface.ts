import { Request } from 'express';
import { UserPayload } from '../types/user-payload.type';

export interface AuthenticatedRequest extends Request {
  user: UserPayload;
}
