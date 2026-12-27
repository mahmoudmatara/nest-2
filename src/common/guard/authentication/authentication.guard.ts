import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { CTXType, IAuth } from '../../interface/auth.interface.js';
import { TokenService } from '../../service/token.service.js';
import { Reflector } from '@nestjs/core';
import { TokenTypeEnum } from '../../enum/token.enum.js';
import { tokenTypeName } from '../../decorator/token.decorator.js';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly tokenService: TokenService,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      const tokenType =
        this.reflector.getAllAndOverride<TokenTypeEnum>(tokenTypeName, [
          context.getHandler(),
          context.getClass(),
        ]) ?? TokenTypeEnum.ACCESS;
      console.log({ context, tokenType });
      const ctxType: CTXType = context.getType();

      let req!: IAuth;
      let authorization!: string;
      switch (ctxType) {
        case 'http':
          req = context.switchToHttp().getRequest();
          authorization = req.headers.authorization as string;
          break;

        // case 'ws':
        //   authorization = context.switchToWs().getClient().handshake
        //     .headers.authorization;
        //   break;

        default:
          break;
      }
      if (!authorization) {
        throw new UnauthorizedException('Missing authorization');
      }
      const [key, credential] = authorization?.split(' ');

      if (!key || !credential) {
        throw new UnauthorizedException('Missing authorization parts');
      }
      switch (key) {
        case 'Bearer':
          const { user, payload } = await this.tokenService.decodeToken({
            authorization: credential,
            tokenType,
          });
          req.user = user;
          req.payload = payload;
          break;
        case 'Basic':
          const [email, password] = Buffer.from(credential, 'base64')
            .toString()
            .split(':');
          req.user = await this.tokenService.basicAuth({ email, password });
          break;

        default:
          throw new UnauthorizedException();
          break;
      }
      console.log({ authorization });
      return true;
    } catch (error: any) {
      throw new UnauthorizedException(error.message);
    }
  }
}
