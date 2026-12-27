require('dotenv').config();

const dns = require('dns');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('../src/config/db');
const User = require('../src/models/userModel');
const { loginSchema } = require('../src/validation/authSchemas');

dns.setServers(['8.8.8.8', '1.1.1.1']);

const promoteAdmin = async () => {
  const parsedAdmin = loginSchema.safeParse({
    userEmail: process.env.ADMIN_EMAIL,
    userPassword: process.env.ADMIN_PASSWORD,
  });
  if (!parsedAdmin.success) {
    throw new Error('Set a valid ADMIN_EMAIL and ADMIN_PASSWORD in .env before running this script.');
  }

  await connectDB();
  try {
    const user = await User.findOne({ userEmail: parsedAdmin.data.userEmail }).select('_id');
    if (!user) {
      throw new Error('No account found. Register this email before running the admin promotion script.');
    }

    const result = await User.updateOne(
      { _id: user._id },
      {
        $set: {
          userRole: 'admin',
          isVerified: true,
          userPassword: await bcrypt.hash(parsedAdmin.data.userPassword, 12),
        },
        $unset: {
          emailVerificationOtpHash: 1,
          emailVerificationOtpExpiresAt: 1,
        },
      }
    );
    if (result.matchedCount !== 1) {
      throw new Error('The account changed during promotion; no admin role was assigned.');
    }

    console.info('Admin account configured.');
  } finally {
    await mongoose.disconnect();
  }
};

promoteAdmin().catch((error) => {
  const knownError = error.message.startsWith('Set a valid ADMIN_EMAIL')
    || error.message.startsWith('No account found.')
    || error.message.startsWith('The account');
  console.error(knownError
    ? error.message
    : `Admin promotion failed: ${error.name || 'Error'}${
      error.code !== undefined ? ` (code ${String(error.code).slice(0, 40)})` : ''
    }`);
  process.exitCode = 1;
});
