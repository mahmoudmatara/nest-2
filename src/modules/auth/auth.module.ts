import { Module } from '@nestjs/common';
import { AuthenticationController } from './auth.controller.js';
import { AuthenticationService } from './auth.service.js';
import { EmailService } from '../../common/service/email.service.js';
import { OAuth2Client } from 'google-auth-library';


@Module({
  imports: [],
  controllers: [AuthenticationController],
  exports: [],
  providers: [AuthenticationService, EmailService, OAuth2Client],
})
export class AuthenticationModule {}
