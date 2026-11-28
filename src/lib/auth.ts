import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { phoneNumber } from "better-auth/plugins";
import { db, schema } from "@/lib/db";
import { isValidE164 } from "@/lib/domain/phone";
import { getSmsSender, OTP_EXPIRES_IN_SECONDS, OTP_LENGTH } from "@/lib/sms";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  // Staff sign in with email and password. Their accounts are only made from an
  // admin's invitation (see services/staff.ts), so signing up this way is off.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, maxPasswordLength: 128 },
  plugins: [
    phoneNumber({
      otpLength: OTP_LENGTH,
      expiresIn: OTP_EXPIRES_IN_SECONDS,
      allowedAttempts: 5,
      phoneNumberValidator: (phone) => isValidE164(phone),
      sendOTP: async ({ phoneNumber: phone, code }) => {
        await getSmsSender().sendVerificationCode(phone, code);
      },
      // Patients have no email: verifying a new number creates the account.
      signUpOnVerification: {
        getTempEmail: (phone) => `${phone.replace(/\D/g, "")}@phone.crossdx.invalid`,
        getTempName: (phone) => phone,
      },
    }),
    // Lets Server Actions set auth cookies; must stay last.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
