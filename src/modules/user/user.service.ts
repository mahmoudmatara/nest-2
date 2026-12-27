import { Injectable } from '@nestjs/common';
import { HUser } from '../../model/user.model.js';

@Injectable()
export class UserService {
  constructor() {}

  async profile(user: HUser) {
    return user;
  }
}
