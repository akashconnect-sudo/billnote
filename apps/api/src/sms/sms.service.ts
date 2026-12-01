import { Injectable, Logger } from '@nestjs/common'

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name)

  private provider(): 'msg91' | 'console' {
    const configured = (process.env.SMS_PROVIDER ?? '').toLowerCase()
    if (configured === 'msg91' || configured === 'console') return configured
    if (process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID) return 'msg91'
    return 'console'
  }

  async sendOtp(input: {
    phoneE164: string
    code: string
  }): Promise<{ delivered: boolean; provider: string }> {
    const provider = this.provider()
    const mobile = input.phoneE164.replace(/\D/g, '') // 91XXXXXXXXXX

    if (provider === 'console') {
      this.logger.warn(`SMS_PROVIDER=console — OTP to ${input.phoneE164}: ${input.code}`)
      return { delivered: false, provider }
    }

    const authKey = process.env.MSG91_AUTH_KEY
    const templateId = process.env.MSG91_TEMPLATE_ID
    if (!authKey || !templateId) {
      throw new Error('MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are required when SMS_PROVIDER=msg91')
    }

    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: authKey,
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile,
        otp: input.code,
        otp_length: 6,
      }),
    })

    const body = (await response.json().catch(() => ({}))) as {
      type?: string
      message?: string
    }
    if (!response.ok || body.type === 'error') {
      this.logger.error(`MSG91 OTP failed: ${response.status} ${JSON.stringify(body)}`)
      throw new Error(body.message ?? 'Failed to send SMS OTP')
    }

    return { delivered: true, provider: 'msg91' }
  }
}
