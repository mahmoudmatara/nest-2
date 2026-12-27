import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import { JwtService } from '@nestjs/jwt';
import { UserModel } from '../../../model/user.model.js';
import { SecurityService } from '../security.service.js';
import { TokenService } from '../../service/token.service.js';
import { UserRepository } from '../../repository/user.repository.js';
import { CacheService } from '../../service/cache.service.js';
import { securityModule } from '../security.module.js';

@Global()
@Module({
  imports: [UserModel, securityModule],
  exports: [
    'REDIS_CLIENT',
    CacheService,
    UserRepository,
    TokenService,
    SecurityService,
    JwtService,
  ],

  providers: [
    {
      provide: 'REDIS_CLIENT',
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        const client = createClient({
          url: configService.get<string>('REDIS_URI'),
        });
        client.on('error', (err) => {
          console.log('REDIS CLIENT ERROR', err);
        });
        await client.connect();
        console.log('REDIS CONNECTED ✌️');
        return client;
      },
    },
    CacheService,
    UserRepository,
    TokenService,
    SecurityService,
    JwtService,
  ],
})
export class SharedAuthenticationModule {}
