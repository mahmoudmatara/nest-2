import {
  BadRequestException,
  Injectable,
  NestMiddleware,
  UnauthorizedException,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { TokenService } from '../service/token.service.js';
import { IAuth } from '../interface/auth.interface.js';
import { TokenTypeEnum } from '../enum/token.enum.js';

@Injectable()
export class AuthenticationMiddleware implements NestMiddleware {
  constructor(private readonly tokenService: TokenService) {}
  async use(
    req: IAuth & { tokenType: TokenTypeEnum },
    res: Response,
    next: NextFunction,
  ) {
    try {
      const { authorization } = req.headers;
      if (!authorization) {
        throw new UnauthorizedException('Unauthorized account');
      }
      const [key, credentials] = authorization.split(' ') || [];
      if (!key || !credentials) {
        throw new UnauthorizedException('Unauthorized account');
      }

      switch (key) {
        case 'Bearer':
          const { payload, user } = await this.tokenService.decodeToken({
            authorization: credentials,
            tokenType: req.tokenType,
          });
          req.user = user;
          req.payload = payload;
          break;
        case 'Basic':
          const [email, password] = Buffer.from(
            credentials,
            'base64',
          ).toString();
          req.user = await this.tokenService.basicAuth({ email, password });
          break;

        default:
          next(new BadRequestException('Invalid authentication approach'));
          break;
      }
      next();
    } catch (error) {
      next(error);
    }
  }
}

export const preAuthMiddleware = (
  tokenType: TokenTypeEnum = TokenTypeEnum.ACCESS,
) => {
  return (
    req: Request & { tokenType: TokenTypeEnum },
    res: Response,
    next: NextFunction,
  ) => {
    req.tokenType = tokenType;
    next();
  };
};

