const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const userModelPath = require.resolve('../../models/userModel');
const sendEmailPath = require.resolve('../../services/sendEmail');
const originalUserModel = require.cache[userModelPath];
const originalSendEmail = require.cache[sendEmailPath];
const bcrypt = require('bcryptjs');
let createdUser;
let loginUserRecord;

const userModelModule = new Module(userModelPath);
userModelModule.exports = {
  findOne: (query) => {
    const result = query.$or ? null : loginUserRecord;
    return {
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
      select: async () => result,
    };
  },
  create: async (user) => {
    createdUser = user;
    return user;
  },
};
require.cache[userModelPath] = userModelModule;

const sendEmailModule = new Module(sendEmailPath);
sendEmailModule.exports = async () => {
  throw new Error('Registration must not send email');
};
require.cache[sendEmailPath] = sendEmailModule;

const { registerUser, loginUser } = require('./authControllers');

test('registration verifies the account without sending an email OTP', async (context) => {
  context.after(() => {
    if (originalUserModel) require.cache[userModelPath] = originalUserModel;
    else delete require.cache[userModelPath];
    if (originalSendEmail) require.cache[sendEmailPath] = originalSendEmail;
    else delete require.cache[sendEmailPath];
  });

  let responseStatus;
  let responseBody;
  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  await registerUser({
    body: {
      userName: 'Flood Helper',
      userEmail: 'helper@example.com',
      userPassword: 'Correct-Horse-42!',
      userPhoneNumber: '+977-9812345678',
      userAddress: 'Kathmandu, Nepal',
    },
  }, response);

  assert.equal(responseStatus, 201);
  assert.equal(responseBody.message, 'Registration successful. You can now log in.');
  assert.equal(createdUser.isVerified, true);
  assert.notEqual(createdUser.userPassword, 'Correct-Horse-42!');
});

test('login succeeds without email verification', async (context) => {
  const previousJwtSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-with-at-least-thirty-two-bytes';
  context.after(() => {
    if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwtSecret;
  });

  loginUserRecord = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    userName: 'Flood Helper',
    userEmail: 'helper@example.com',
    userPassword: await bcrypt.hash('Correct-Horse-42!', 4),
    userRole: 'admin',
    isVerified: false,
  };

  let responseStatus;
  let responseBody;
  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  await loginUser({
    body: {
      userEmail: 'helper@example.com',
      userPassword: 'Correct-Horse-42!',
    },
  }, response);

  assert.equal(responseStatus, 200);
  assert.equal(responseBody.user.userRole, 'admin');
  assert.ok(responseBody.token);
});
