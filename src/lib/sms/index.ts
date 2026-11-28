import { logger } from "@/lib/logger";

export interface SmsSender {
  sendVerificationCode(phoneNumber: string, code: string): Promise<void>;
  /** A short notice, e.g. that the patient's specialists are ready. */
  sendMessage(phoneNumber: string, text: string): Promise<void>;
}

type DevCode = { code: string; sentAt: number };
const globalForSms = globalThis as unknown as { crossdxDevCodes?: Map<string, DevCode> };
const devCodes = (globalForSms.crossdxDevCodes ??= new Map<string, DevCode>());

/** Development sender: nothing is sent; the code goes to the server log. */
class DevSmsSender implements SmsSender {
  async sendVerificationCode(phoneNumber: string, code: string): Promise<void> {
    devCodes.set(phoneNumber, { code, sentAt: Date.now() });
    logger.info("DEV SMS: verification code (not sent to a phone)", { phoneNumber, code });
  }

  async sendMessage(phoneNumber: string, text: string): Promise<void> {
    logger.info("DEV SMS: message (not sent to a phone)", { phoneNumber, text });
  }
}

/** Add a real provider here and select it with SMS_PROVIDER. */
export function getSmsSender(): SmsSender {
  const provider = process.env.SMS_PROVIDER ?? "dev";
  if (provider === "dev") {
    if (process.env.NODE_ENV === "production") {
      logger.warn("SMS_PROVIDER=dev in production: verification codes are only logged");
    }
    return new DevSmsSender();
  }
  throw new Error(`Unknown SMS_PROVIDER "${provider}"`);
}

/** The last dev-mode code for a number, shown on screen only when explicitly enabled. */
export function peekDevCode(phoneNumber: string): string | null {
  if (process.env.SMS_PROVIDER && process.env.SMS_PROVIDER !== "dev") return null;
  if (process.env.SMS_DEV_SHOW_CODE !== "true") return null;
  const entry = devCodes.get(phoneNumber);
  if (!entry || Date.now() - entry.sentAt > OTP_EXPIRES_IN_SECONDS * 1000) return null;
  return entry.code;
}

export const OTP_LENGTH = 5;
export const OTP_EXPIRES_IN_SECONDS = 300;
export const OTP_RESEND_SECONDS = 30;
