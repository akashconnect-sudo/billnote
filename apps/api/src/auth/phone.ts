/** Normalize Indian mobile input to +91XXXXXXXXXX */
export function toIndianE164(input: string): string | null {
  const trimmed = input.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`
  }
  if (digits.length === 12 && /^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`
  }
  if (/^\+91[6-9]\d{9}$/.test(trimmed)) return trimmed
  return null
}
