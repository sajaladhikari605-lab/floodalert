const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

const userModelPath = require.resolve('../models/userModel');
const originalUserModel = require.cache[userModelPath];
const userId = '507f1f77bcf86cd799439011';
const userModelModule = new Module(userModelPath);
userModelModule.exports = {
  findById: () => ({
    select: async () => ({
      _id: { toString: () => userId },
      userRole: 'user',
      isVerified: false,
    }),
  }),
};
require.cache[userModelPath] = userModelModule;

const { authenticate, optionalAuthenticate } = require('./authMiddleware');

test('authenticated requests do not require email verification', async (context) => {
  const previousJwtSecret = process.env.JWT_SECRET;
  const secret = 'middleware-test-secret-at-least-32-bytes';
  process.env.JWT_SECRET = secret;
  context.after(() => {
    if (originalUserModel) require.cache[userModelPath] = originalUserModel;
    else delete require.cache[userModelPath];
    if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwtSecret;
  });

  const token = jwt.sign({ sub: userId }, secret, { expiresIn: '1m' });
  const request = {
    get: () => `Bearer ${token}`,
  };
  let responseStatus;
  const response = {
    status(status) {
      responseStatus = status;
      return this;
    },
    json() {
      return this;
    },
  };
  let nextError;

  await authenticate(request, response, (error) => {
    nextError = error;
  });

  assert.equal(nextError, undefined);
  assert.equal(responseStatus, undefined);
  assert.deepEqual(request.user, { id: userId, role: 'user' });
});

test('optional authentication allows a guest without assigning a user', async () => {
  const request = { get: () => '' };
  let nextError;

  await optionalAuthenticate(request, {}, (error) => {
    nextError = error;
  });

  assert.equal(nextError, undefined);
  assert.equal(request.user, null);
});
