import { MiddlewareConsumer, Module } from '@nestjs/common';
import { UserService } from './user.service.js';
import { UserController } from './user.controller.js';


@Module({
  imports: [],
  providers: [UserService],
  controllers: [UserController],
})
export class User1module {
  configure(consumer: MiddlewareConsumer) {
    // consumer
    //   .apply(preAuthMiddleware(), AuthenticationMiddleware)
    //   .exclude({ path: 'user/rotate-token', method: RequestMethod.POST })
    //   .forRoutes(UserController);
    // consumer
    //   .apply(preAuthMiddleware(TokenTypeEnum.REFRESH), AuthenticationMiddleware)
    //   .forRoutes({ path: 'user/rotate-token', method: RequestMethod.POST });
  }
}
