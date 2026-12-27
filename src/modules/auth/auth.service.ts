import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IUser } from '../../common/interface/user.interface.js';
import { UserRepository } from '../../common/repository/user.repository.js';
import { ProviderEnum } from '../../common/enum/user.enum.js';
import { SecurityService } from '../../common/module/security.service.js';
import { CacheService } from '../../common/service/cache.service.js';
import { EmailService } from '../../common/service/email.service.js';
import { createOtp } from '../../common/utils/otp.js';
import { emailEvent } from '../../common/event/email.event.js';
import { EmailSubjectEnum } from '../../common/enum/email.enum.js';
import {
  ConfirmEmailDto,
  LoginDto,
  ResendConfirmEmailDto,
  SignUpDto,
} from './dto/auth.dto.js';
import { TokenService } from '../../common/service/token.service.js';
import {
  ILoginResponse,
  ISignupWithGmailResponse,
} from './entities/auth.entities.js';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthenticationService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly securityService: SecurityService,
    private readonly cacheService: CacheService,
    private readonly emailService: EmailService,
    private readonly tokenService: TokenService,
    private readonly client: OAuth2Client,
    private readonly configService: ConfigService,
  ) {}

  async signup({
    email,
    password,
    phone,
    username,
    DOB,
    gender,
  }: SignUpDto): Promise<IUser> {
    const exist = await this.userRepository.findOne({ filter: { email } });
    if (exist) {
      throw new ConflictException('Email already exists');
    }
    const user = await this.userRepository.createOne({
      data: {
        email,
        password,
        phone,
        username,
        DOB,
        gender,
      },
    });

    await this.sendEmailOtp({
      username,
      email,
      subject: EmailSubjectEnum.CONFIRM_EMAIL,
    });
    return user.toJSON();
  }

  async sendEmailOtp({
    username,
    email,
    subject,
    expiresIn = 120,
    maxTrails = 3,
    blockSecond = 300,
  }: {
    username?: string;
    email: string;
    subject: EmailSubjectEnum;
    expiresIn?: number;
    maxTrails?: number;
    blockSecond?: number;
  }) {
    const existOtpTtl = await this.cacheService.ttl({
      key: this.emailService.UserEmailKey({ email, subject }),
    });
    if (existOtpTtl > 0) {
      throw new ConflictException(
        `Sorry we cannot create new otp until existing one become expired please try again later after ${existOtpTtl}s`,
      );
    }
    const oldTrails =
      (await this.cacheService.get({
        key: this.emailService.UserEmailTrailsKey({ email, subject }),
      })) ?? 0;
    if (oldTrails >= maxTrails) {
      throw new BadRequestException('Max otp trails reached');
    }

    const code = createOtp();
    await this.cacheService.set({
      key: this.emailService.UserEmailKey({ email, subject }),
      ttl: expiresIn, //end ttl after 2minutes
      value: await this.securityService.hash(code.toString()),
    });

    const currentTrails = await this.cacheService.incrBy({
      key: this.emailService.UserEmailTrailsKey({ email, subject }),
    });

    if (currentTrails === maxTrails) {
      await this.cacheService.expire({
        key: this.emailService.UserEmailTrailsKey({ email, subject }),
        ttl: blockSecond,
      });
    }
    emailEvent.emit('sendEmail', () => {
      this.emailService.sendEmail({
        to: [email],
        subject,
        html: this.emailService.verifyEmailTemplate({
          username,
          email,
          subject,
          title: subject,
          code: code,
        }),
      });
    });
  }

  async confirmEmail({ email, otp }: ConfirmEmailDto): Promise<void> {
    const account = await this.userRepository.findOne({
      filter: {
        email,
        provider: ProviderEnum.SYSTEM,
        confirmEmail: { $exists: false },
      },
    });
    if (!account) throw new NotFoundException('Email not Exists');

    const getHashOtp = await this.cacheService.get({
      key: this.emailService.UserEmailKey({
        email,
        subject: EmailSubjectEnum.CONFIRM_EMAIL,
      }),
    });
    if (!getHashOtp || !(await this.securityService.compare(otp, getHashOtp))) {
      throw new ConflictException('Invalid Otp');
    }
    account.confirmEmail = new Date();
    await account.save();
    await this.cacheService.del({
      key: await this.cacheService.keys({
        prefix: this.emailService.UserEmailKey({
          email,
          subject: EmailSubjectEnum.CONFIRM_EMAIL,
        }),
      }),
    });
  }

  async resendConfirmEmail({ email }: ResendConfirmEmailDto): Promise<void> {
    const account = await this.userRepository.findOne({
      filter: {
        email,
        provider: ProviderEnum.SYSTEM,
        confirmEmail: { $exists: false },
      },
    });
    if (!account) throw new NotFoundException('Email not Exist');
    await this.sendEmailOtp({ email, subject: EmailSubjectEnum.CONFIRM_EMAIL });
    return;
  }

  async login(
    { email, password, FCM }: LoginDto,
    issuer: string,
  ): Promise<ILoginResponse> {
    const account = await this.userRepository.findOne({
      filter: {
        email,
        provider: ProviderEnum.SYSTEM,
        confirmEmail: { $exists: true },
      },
    });
    if (!account) {
      throw new NotFoundException('Invalid login data');
    }
    const match = await this.securityService.compare(
      password,
      account.password,
    );
    if (!match) throw new NotFoundException('Invalid login data');

    return await this.tokenService.createLoginCredentials({
      user: account,
      issuer,
    });
  }

  async verifyGoogleAccount(idToken: string): Promise<TokenPayload> {
    const ticket = await this.client.verifyIdToken({
      idToken,
      audience:
        (this.configService.get<string>('WEB_CLIENT_IDS') as string).split(
          ',',
        ) || [],
    });

    const payload = ticket.getPayload();
    if (!payload?.email_verified) {
      throw new BadRequestException('Fail to verify this google account');
    }
    return payload;
  }

  async signupWithGmail(
    { idToken }: { idToken: string },
    issuer: string,
  ): Promise<ISignupWithGmailResponse> {
    const { email, picture, name } = await this.verifyGoogleAccount(idToken);
    const existAccount = await this.userRepository.findOne({
      filter: { email },
    });
    if (existAccount) {
      if (existAccount.provider != ProviderEnum.GOOGLE) {
        throw new ConflictException('Invalid login provider');
      }
      return {
        status: 200,
        credentials: await this.tokenService.createLoginCredentials({
          user: existAccount,
          issuer,
        }),
      };
    }
    const user = await this.userRepository.createOne({
      data: {
        email,
        username: name,
        image: picture,
        confirmEmail: new Date(),
        provider: ProviderEnum.GOOGLE,
      },
    });

    return {
      status: 201,
      credentials: await this.tokenService.createLoginCredentials({
        user,
        issuer,
      }),
    };
  }
}
