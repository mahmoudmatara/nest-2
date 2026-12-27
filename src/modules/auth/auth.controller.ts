import { AuthenticationService } from './auth.service.js';
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ConfirmEmailDto,
  LoginDto,
  ResendConfirmEmailDto,
  SignUpDto,
} from './dto/auth.dto.js';
import type { Request, Response } from 'express';
import { getIssuer } from '../../common/utils/issuer.js';

@Controller('auth')
export class AuthenticationController {
  constructor(private readonly authenticationService: AuthenticationService) {}

  @HttpCode(HttpStatus.OK)
  @Post('/login')
  async login(@Req() req: Request, @Body() body: LoginDto) {
    const data = await this.authenticationService.login(body, getIssuer(req));
    return { data };
  }

  @Post('/signup')
  async signup(
    @Body()
    body: SignUpDto,
  ) {
    const data = await this.authenticationService.signup(body);
    return { message: `signup successfully`, data };
  }

  @Post('/signup_with_gmail')
  async signupWithGmail(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: any,
  ) {
    const { credentials, status } = await this.authenticationService.signupWithGmail(body, getIssuer(req));
    res.status(status);
    return { message: `signup successfully`, credentials };
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Patch('/confirm_Email')
  async confirmEmail(
    @Body()
    body: ConfirmEmailDto,
  ) {
    return await this.authenticationService.confirmEmail(body);
  }

  @HttpCode(HttpStatus.OK)
  @Patch('/resend_confirm_Email')
  async resendConfirmEmail(
    @Body()
    body: ResendConfirmEmailDto,
  ) {
    return await this.authenticationService.resendConfirmEmail(body);
  }
}
