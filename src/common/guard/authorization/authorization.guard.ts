import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { CTXType } from '../../interface/auth.interface.js';
import { Reflector } from '@nestjs/core';
import { HUser } from '../../../model/user.model.js';
import { roleName } from '../../decorator/role.decorator.js';
import { RoleEnum } from '../../enum/user.enum.js';

@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const currentRequiredRole = this.reflector.getAllAndOverride<RoleEnum>(
        roleName,
        [context.getHandler(), context.getClass()],
      );
      console.log({ context });
      const ctxType: CTXType = context.getType();

      let user!: HUser;
      switch (ctxType) {
        case 'http':
          user = context.switchToHttp().getRequest().user;
          break;

        // case 'ws':
        //   user = context.switchToWs().getClient().data.user
        //     .headers.authorization;
        //   break;

        default:
          break;
      }

      return user?.role === currentRequiredRole;
    } catch (error) {
      return false;
    }
  }
}
