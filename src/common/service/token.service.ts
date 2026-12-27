import { ConfigService } from '@nestjs/config';
import { CacheService } from './cache.service.js';
import { UserRepository } from '../repository/user.repository.js';
import mongoose from 'mongoose';
import jwt, { JwtPayload, Secret, SignOptions } from 'jsonwebtoken';
import { RoleEnum } from '../enum/user.enum.js';
import { TokenTypeEnum } from '../enum/token.enum.js';
import {
  BadGatewayException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { toObjectId } from '../utils/objectid.js';
import { HUser } from '../../model/user.model.js';
import { randomUUID } from 'crypto';
import { SecurityService } from '../module/security.service.js';
import { JwtService } from '@nestjs/jwt';

type UserIdType = mongoose.Types.ObjectId | string;

export type JwtPayloadType = JwtPayload & {
  sub: string;
  aud: string[];
  jti: string;
  iat: number;
};

@Injectable()
export class TokenService {
  private readonly ACCESS_ADMIN_TOKEN_SIGNATURE: string;
  private readonly ACCESS_USER_TOKEN_SIGNATURE: string;
  private readonly ACCESS_TOKEN_EXPIRES_IN: number;
  private readonly REFRESH_ADMIN_TOKEN_SIGNATURE: string;
  private readonly REFRESH_USER_TOKEN_SIGNATURE: string;
  private readonly REFRESH_TOKEN_EXPIRES_IN: number;
  constructor(
    private readonly configService: ConfigService,
    private readonly cacheService: CacheService,
    private readonly userRepository: UserRepository,
    private readonly securityService: SecurityService,
    private readonly jwtService: JwtService,
  ) {
    this.ACCESS_ADMIN_TOKEN_SIGNATURE = this.configService.get<string>(
      'ACCESS_ADMIN_TOKEN_SIGNATURE',
    ) as string;
    this.ACCESS_USER_TOKEN_SIGNATURE = this.configService.get<string>(
      'ACCESS_USER_TOKEN_SIGNATURE',
    ) as string;
    this.ACCESS_TOKEN_EXPIRES_IN = Number(
      this.configService.get<number>('ACCESS_TOKEN_EXPIRES_IN') as number,
    );
    this.REFRESH_ADMIN_TOKEN_SIGNATURE = this.configService.get<string>(
      'REFRESH_ADMIN_TOKEN_SIGNATURE',
    ) as string;
    this.REFRESH_USER_TOKEN_SIGNATURE = this.configService.get<string>(
      'REFRESH_USER_TOKEN_SIGNATURE',
    ) as string;
    this.REFRESH_TOKEN_EXPIRES_IN = Number(
      this.configService.get<number>('REFRESH_TOKEN_EXPIRES_IN') as number,
    );
  }

  async basicAuth({ email, password }: { email: string; password: string }) {
    const account = await this.userRepository.findOne({
      filter: { email },
    });
    if (!account) throw new NotFoundException('Invalid login data');

    const match = await this.securityService.compare(
      password,
      account.password,
    );
    if (!match) throw new NotFoundException('Invalid login data');
    return account;
  }

  async createLoginCredentials({
    user,
    issuer,
  }: {
    user: HUser;
    issuer: string;
  }): Promise<{ access_token: string; refresh_token: string }> {
    const { accessSignature, refreshSignature } = await this.getTokenSignatures(
      { role: user.role },
    );
    const jwtid = randomUUID();

    const access_token = await this.createToken({
      payload: {},
      secret: accessSignature,
      options: {
        subject: user.id,
        issuer,
        audience: [user.role],
        expiresIn: this.ACCESS_TOKEN_EXPIRES_IN,
        jwtid,
      },
    });
    const refresh_token = await this.createToken({
      payload: {},
      secret: refreshSignature,
      options: {
        subject: user.id,
        issuer,
        audience: [user.role],
        expiresIn: this.REFRESH_TOKEN_EXPIRES_IN,
        jwtid,
      },
    });
    return { access_token, refresh_token };
  }

  async getTokenSignatures({
    role = RoleEnum.USER,
  }: {
    role: RoleEnum;
  }): Promise<{ accessSignature: string; refreshSignature: string }> {
    let signatures: { accessSignature: string; refreshSignature: string };
    switch (role) {
      case RoleEnum.ADMIN:
        signatures = {
          accessSignature: this.ACCESS_ADMIN_TOKEN_SIGNATURE,
          refreshSignature: this.REFRESH_ADMIN_TOKEN_SIGNATURE,
        };
        break;
      default:
        signatures = {
          accessSignature: this.ACCESS_USER_TOKEN_SIGNATURE,
          refreshSignature: this.REFRESH_USER_TOKEN_SIGNATURE,
        };
        break;
    }
    return signatures;
  }

  async createToken({
    payload,
    options,
    secret = this.ACCESS_USER_TOKEN_SIGNATURE,
  }: {
    payload: string | Buffer | object;
    options?: SignOptions;
    secret: Secret;
  }): Promise<string> {
    return this.jwtService.signAsync(payload as JwtPayload, {
      secret,
      ...options,
    });
  }

  async decodeToken({
    authorization,
    tokenType = TokenTypeEnum.ACCESS,
  }: {
    authorization: string;
    tokenType?: TokenTypeEnum;
  }): Promise<{ user: HUser; payload: JwtPayloadType }> {
    const decoded = jwt.decode(authorization) as JwtPayloadType;
    if (!decoded || typeof decoded === 'string' || !decoded.aud) {
      throw new UnauthorizedException('Invalid Token');
    }
    const payload = await this.verifyToken({
      token: authorization,
      secret: await this.getSignature({
        tokenType,
        role: decoded.aud[0] as RoleEnum,
      }),
    });
    if (!payload?.sub) throw new BadGatewayException('Missing token payload');

    if (
      await this.cacheService.exist({
        key: this.userRevokeTokenKey({ userId: payload.sub, jti: payload.jti }),
      })
    ) {
      throw new UnauthorizedException('Expires login credentials');
    }

    const user = await this.userRepository.findById({
      id: toObjectId(payload.sub),
    });
    if (!user) throw new NotFoundException('Invalid user account');

    if ((user.changeCredentialsTime?.getTime() ?? 0) > payload.iat * 1000) {
      throw new UnauthorizedException('Expires login credentials');
    }

    return { user, payload };
  }

  async getSignature({
    tokenType = TokenTypeEnum.ACCESS,
    role = RoleEnum.USER,
  }: {
    tokenType: TokenTypeEnum;
    role?: RoleEnum;
  }): Promise<string> {
    const { accessSignature, refreshSignature } = await this.getTokenSignatures(
      { role },
    );
    return tokenType == TokenTypeEnum.ACCESS
      ? accessSignature
      : refreshSignature;
  }

  async verifyToken({
    token,
    secret,
  }: {
    token: string;
    secret: Secret;
  }): Promise<JwtPayloadType> {
    try {
      return (await this.jwtService.verifyAsync(token, {
        secret,
      })) as JwtPayloadType;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  userBaseKey({ userId }: { userId: UserIdType }): string {
    return `User::${userId.toString()}`;
  }

  userBaseRevokeTokenKey({ userId }: { userId: UserIdType }): string {
    return `${this.userBaseKey({ userId })}::Revoke_token`;
  }

  userRevokeTokenKey({
    userId,
    jti,
  }: {
    userId: UserIdType;
    jti: string;
  }): string {
    return `${this.userBaseRevokeTokenKey({ userId })}::${jti}`;
  }

  // but use Logout
  async createRevokeToken({ payload }: { payload: JwtPayloadType }) {
    const consumedTime = Math.ceil(Date.now() / 1000) - payload.iat;
    const ttl = this.REFRESH_TOKEN_EXPIRES_IN - consumedTime;

    await this.cacheService.set({
      key: this.userRevokeTokenKey({ userId: payload.sub, jti: payload.jti }),
      value: payload.jti,
      ttl,
    });
  }
}
