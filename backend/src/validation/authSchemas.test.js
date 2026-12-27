const test = require('node:test');
const assert = require('node:assert/strict');
const {
  registerSchema,
  emailOtpSchema,
  resetPasswordSchema,
} = require('./authSchemas');

const validRegistration = {
  userName: 'Flood Helper',
  userEmail: 'helper@example.com',
  userPassword: 'Correct-Horse-42!',
  userPhoneNumber: '+977-9812345678',
  userAddress: 'Kathmandu, Nepal',
};

test('registration normalizes email and rejects client-supplied roles', () => {
  const parsed = registerSchema.safeParse({
    ...validRegistration,
    userEmail: ' HELPER@EXAMPLE.COM ',
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.userEmail, 'helper@example.com');

  const withRole = registerSchema.safeParse({ ...validRegistration, userRole: 'admin' });
  assert.equal(withRole.success, false);
});

test('OTP validation requires exactly six numeric digits', () => {
  assert.equal(emailOtpSchema.safeParse({
    userEmail: 'helper@example.com',
    otp: '012345',
  }).success, true);
  assert.equal(emailOtpSchema.safeParse({
    userEmail: 'helper@example.com',
    otp: '12345',
  }).success, false);
});

test('password reset rejects passwords longer than bcrypt supports', () => {
  const result = resetPasswordSchema.safeParse({
    userEmail: 'helper@example.com',
    otp: '123456',
    newPassword: 'é'.repeat(37),
  });
  assert.equal(result.success, false);
});
