import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { UserPayload } from '../../common/types/user-payload.type';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true; // No roles required, allow access
    }

    const request = context.switchToHttp().getRequest();
    const user: UserPayload = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    const hasRole = requiredRoles.includes(user.role);

    if (!hasRole) {
      throw new ForbiddenException(
        `Access denied. Required roles: ${requiredRoles.join(', ')}`,
      );
    }

    return true;
  }
}

                                    
// │  USER MAKES REQUEST                                                          │
// │  ↓                                                                           │
// │  1. Request arrives at NestJS                                                │
// │     Example: PATCH /users/123/role (Change role to SUPERVISOR)               │
// │                                                                              │
// │  2. BetterAuthGuard runs                                                     │
// │     ├── Extract token from Authorization header                              │
// │     ├── Validate with Better Auth                                            │
// │     ├── Load user from database                                              │
// │     └── Attach to request: request.user = { role: "ADMIN" }                  │
// │                                                                              │
// │  3. RolesGuard runs                                                          │
// │     ├── Read @Roles(ADMIN) decorator                                         │
// │     ├── Check: Is user.role in [ADMIN]?                                      │
// │     └── Decision: YES → Continue | NO → 403 Forbidden                        │
// │                                                                              │
// │  4. If passed both guards                                                    │
// │     └── Controller method executes                                           │
// │                                                                              │
// │  5. Response sent to user                                                    │
// │                                      