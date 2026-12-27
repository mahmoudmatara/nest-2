import { Request } from 'express';
import { HUser } from '../../model/user.model.js';
import { JwtPayloadType } from '../service/token.service.js';

export type CTXType = 'http' | 'ws' | 'gql' | 'rpc';

export interface IAuth extends Request {
  user: HUser;
  payload: JwtPayloadType;
}
