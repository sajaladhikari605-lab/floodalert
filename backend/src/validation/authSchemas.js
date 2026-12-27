const { z } = require('zod');

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string()
  .min(8)
  .max(72)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be no more than 72 bytes',
  });
const otp = z.string().regex(/^\d{6}$/, 'OTP must contain exactly 6 digits');

const registerSchema = z.object({
  userName: z.string().trim().min(2).max(60),
  userEmail: email,
  userPassword: password,
  userPhoneNumber: z.string().trim().regex(/^\+?[0-9().\s-]{7,20}$/),
  userAddress: z.string().trim().min(3).max(200),
}).strict();

const loginSchema = z.object({
  userEmail: email,
  userPassword: z.string()
    .min(1)
    .max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
      message: 'Password must be no more than 72 bytes',
    }),
}).strict();

const emailOtpSchema = z.object({
  userEmail: email,
  otp,
}).strict();

const emailSchema = z.object({
  userEmail: email,
}).strict();

const resetPasswordSchema = z.object({
  userEmail: email,
  otp,
  newPassword: password,
}).strict();

module.exports = {
  registerSchema,
  loginSchema,
  emailOtpSchema,
  emailSchema,
  resetPasswordSchema,
};
