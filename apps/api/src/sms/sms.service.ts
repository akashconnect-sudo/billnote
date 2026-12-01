import { Injectable, Logger } from '@nestjs/common'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name)

  private provider(): 'sns' | 'msg91' | 'console' {
    const configured = (process.env.SMS_PROVIDER ?? '').toLowerCase()
    if (configured === 'sns' || configured === 'msg91' || configured === 'console') {
      return configured
    }
    if (process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID) return 'msg91'
    if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) return 'sns'
    return 'console'
  }

  async sendOtp(input: {
    phoneE164: string
    code: string
  }): Promise<{ delivered: boolean; provider: string }> {
    const provider = this.provider()

    if (provider === 'console') {
      this.logger.warn(`SMS_PROVIDER=console — OTP to ${input.phoneE164}: ${input.code}`)
      return { delivered: false, provider }
    }

    if (provider === 'sns') {
      return this.sendViaSns(input)
    }

    return this.sendViaMsg91(input)
  }

  private async sendViaSns(input: {
    phoneE164: string
    code: string
  }): Promise<{ delivered: boolean; provider: string }> {
    const region = process.env.AWS_REGION ?? 'ap-south-1'
    const senderId = process.env.SNS_SENDER_ID // optional, e.g. BILLNOTE (max 11 chars, where supported)
    const client = new SNSClient({ region })

    const message = `Your BILLNOTE OTP is ${input.code}. Valid for 10 minutes. Do not share this code.`

    await client.send(
      new PublishCommand({
        PhoneNumber: input.phoneE164,
        Message: message,
        MessageAttributes: {
          'AWS.SNS.SMS.SMSType': {
            DataType: 'String',
            StringValue: 'Transactional',
          },
          ...(senderId
            ? {
                'AWS.SNS.SMS.SenderID': {
                  DataType: 'String',
                  StringValue: senderId,
                },
              }
            : {}),
        },
      }),
    )

    return { delivered: true, provider: 'sns' }
  }

  private async sendViaMsg91(input: {
    phoneE164: string
    code: string
  }): Promise<{ delivered: boolean; provider: string }> {
    const mobile = input.phoneE164.replace(/\D/g, '')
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
