import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { tokenTypeName } from './token.decorator.js';
import { TokenTypeEnum } from '../enum/token.enum.js';
import { roleName } from './role.decorator.js';
import { RoleEnum } from '../enum/user.enum.js';
import { AuthenticationGuard } from '../guard/authentication/authentication.guard.js';
import { AuthorizationGuard } from '../guard/authorization/authorization.guard.js';

export const Auth = (role: RoleEnum, tokenType: TokenTypeEnum) => {
  return applyDecorators(
    SetMetadata(tokenTypeName, tokenType),
    SetMetadata(roleName, role),
    UseGuards(AuthenticationGuard, AuthorizationGuard),
  );
};
