const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  registerUser,
  loginUser,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getCurrentUser,
} = require('../../controllers/auth/authControllers');
const { authenticate } = require('../../middleware/authMiddleware');
const validateRequest = require('../../middleware/validateRequest');
const {
  registerSchema,
  loginSchema,
  emailOtpSchema,
  emailSchema,
  resetPasswordSchema,
} = require('../../validation/authSchemas');

const router = express.Router();

const createAuthLimiter = (limit) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication requests. Try again later.' },
});

const registrationLimiter = createAuthLimiter(5);
const loginLimiter = createAuthLimiter(10);
const otpLimiter = createAuthLimiter(5);

router.post('/register', registrationLimiter, validateRequest(registerSchema), registerUser);
router.post('/login', loginLimiter, validateRequest(loginSchema), loginUser);
router.post('/verify-email', otpLimiter, validateRequest(emailOtpSchema), verifyEmail);
router.post('/resend-verification', otpLimiter, validateRequest(emailSchema), resendVerification);
router.post('/forgotPassword', otpLimiter, validateRequest(emailSchema), forgotPassword);
router.post('/reset-password', otpLimiter, validateRequest(resetPasswordSchema), resetPassword);
router.get('/me', authenticate, getCurrentUser);

module.exports = router;
