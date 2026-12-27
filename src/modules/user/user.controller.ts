import { Controller, Get } from '@nestjs/common';
import { TokenTypeEnum } from '../../common/enum/token.enum.js';
import { User } from '../../common/decorator/user.decorator.js';
import { type HUser } from '../../model/user.model.js';
import { UserService } from './user.service.js';
import { RoleEnum } from '../../common/enum/user.enum.js';
import { Auth } from '../../common/decorator/auth.decorator.js';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Auth(RoleEnum.USER, TokenTypeEnum.ACCESS)
  @Get('/profile')
  async profile(@User() user: HUser) {
    const data = await this.userService.profile(user);
    return { data };
  }
}
