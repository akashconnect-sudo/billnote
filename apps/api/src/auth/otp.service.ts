import { createHash, randomInt } from 'node:crypto'
import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { users } from '@billnote/db'
import { fail, ok } from '../common/envelope.js'
import { RedisService } from '../redis/redis.service.js'
import { SmsService } from '../sms/sms.service.js'
import { AuthService } from './auth.service.js'
import { toIndianE164 } from './phone.js'

export type OtpPurpose = 'login' | 'signup'

type StoredOtp = {
  hash: string
  attempts: number
  purpose: OtpPurpose
}

@Injectable()
export class OtpService {
  private readonly ttlSeconds = 60 * 10
  private readonly maxAttempts = 5

  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SmsService) private readonly sms: SmsService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async request(input: {
    phone: string
    purpose: OtpPurpose
    ip?: string
  }) {
    const phoneE164 = toIndianE164(input.phone)
    if (!phoneE164) {
      throw new BadRequestException(
        fail('VALIDATION', 'Enter a valid Indian mobile like 9876543210 or +919876543210.'),
      )
    }

    const rate = await this.redis.hitRateLimit(`rl:sms-otp:${phoneE164}`, 5, 60 * 15)
    if (!rate.allowed) {
      throw new UnauthorizedException(
        fail('RATE_LIMITED', 'Too many OTP requests. Try again in a few minutes.'),
      )
    }

    const existing = await users.findUserByIdentifier(phoneE164)
    if (input.purpose === 'login' && (!existing || existing.status !== 'active' || existing.deletedAt)) {
      throw new UnauthorizedException(
        fail('UNAUTHENTICATED', 'No account found for that mobile number.'),
      )
    }
    if (input.purpose === 'signup' && existing) {
      throw new BadRequestException(
        fail('CONFLICT', 'That mobile number is already registered. Log in instead.'),
      )
    }

    const code = String(randomInt(100000, 999999))
    const payload: StoredOtp = {
      hash: this.hashCode(phoneE164, input.purpose, code),
      attempts: 0,
      purpose: input.purpose,
    }
    await this.redis.setJson(this.key(phoneE164, input.purpose), payload, this.ttlSeconds)

    const sent = await this.sms.sendOtp({ phoneE164, code })
    const exposeCode =
      process.env.NODE_ENV !== 'production' || process.env.SMS_EXPOSE_OTP === 'true'

    return ok({
      sent: sent.delivered || sent.provider === 'console',
      delivered: sent.delivered,
      provider: sent.provider,
      phoneE164,
      expiresIn: this.ttlSeconds,
      ...(exposeCode ? { devCode: code } : {}),
    })
  }

  async verifyLogin(input: {
    phone: string
    code: string
    platform?: string
    userAgent?: string
    ip?: string
  }) {
    const phoneE164 = toIndianE164(input.phone)
    if (!phoneE164) {
      throw new BadRequestException(fail('VALIDATION', 'Enter a valid Indian mobile number.'))
    }
    await this.assertValidCode(phoneE164, 'login', input.code)

    const user = await users.findUserByIdentifier(phoneE164)
    if (!user || user.status !== 'active' || user.deletedAt) {
      throw new UnauthorizedException(
        fail('UNAUTHENTICATED', 'No account found for that mobile number.'),
      )
    }

    await users.putLoginEvent({
      userId: user.id,
      identifier: phoneE164,
      success: true,
      reason: 'sms_otp',
      ip: input.ip,
      userAgent: input.userAgent,
    })

    return this.auth.completeOtpLogin({
      userId: user.id,
      platform: input.platform,
      userAgent: input.userAgent,
      ip: input.ip,
    })
  }

  async verifySignup(input: {
    fullName: string
    phone: string
    password: string
    code: string
    email?: string
    platform?: string
    userAgent?: string
    ip?: string
  }) {
    const phoneE164 = toIndianE164(input.phone)
    if (!phoneE164) {
      throw new BadRequestException(fail('VALIDATION', 'Enter a valid Indian mobile number.'))
    }
    await this.assertValidCode(phoneE164, 'signup', input.code)
    return this.auth.signup({
      fullName: input.fullName,
      phoneE164,
      email: input.email,
      password: input.password,
      platform: input.platform,
      userAgent: input.userAgent,
      ip: input.ip,
    })
  }

  private async assertValidCode(phoneE164: string, purpose: OtpPurpose, code: string) {
    const key = this.key(phoneE164, purpose)
    const stored = await this.redis.getJson<StoredOtp>(key)
    if (!stored || stored.purpose !== purpose) {
      throw new UnauthorizedException(
        fail('UNAUTHENTICATED', 'OTP expired or not found. Request a new code.'),
      )
    }
    if (stored.attempts >= this.maxAttempts) {
      await this.redis.del(key)
      throw new UnauthorizedException(
        fail('RATE_LIMITED', 'Too many wrong codes. Request a new OTP.'),
      )
    }

    const expected = this.hashCode(phoneE164, purpose, code.trim())
    if (expected !== stored.hash) {
      stored.attempts += 1
      await this.redis.setJson(key, stored, this.ttlSeconds)
      throw new UnauthorizedException(fail('UNAUTHENTICATED', 'That OTP is incorrect.'))
    }

    await this.redis.del(key)
  }

  private key(phoneE164: string, purpose: OtpPurpose) {
    return `otp:sms:${purpose}:${phoneE164}`
  }

  private hashCode(phoneE164: string, purpose: OtpPurpose, code: string) {
    return createHash('sha256')
      .update(`${purpose}:${phoneE164}:${code}:${process.env.JWT_ACCESS_SECRET ?? 'otp'}`)
      .digest('hex')
  }
}
