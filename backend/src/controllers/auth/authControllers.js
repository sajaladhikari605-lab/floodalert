const { randomInt } = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../../models/userModel');
const sendEmail = require('../../services/sendEmail');
const { getJwtSecret, getJwtExpiresIn } = require('../../config/auth');

const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES || 10);

const createOtp = () => randomInt(100000, 1000000).toString();

const getOtpExpiry = () => {
  if (!Number.isInteger(OTP_EXPIRY_MINUTES) || OTP_EXPIRY_MINUTES < 1 || OTP_EXPIRY_MINUTES > 30) {
    throw new Error('OTP_EXPIRY_MINUTES must be an integer from 1 to 30');
  }
  return new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
};

const hashOtp = (otp) => bcrypt.hash(otp, 10);

const sendOtpEmail = async (userEmail, subject, otp) => {
  try {
    await sendEmail({
      userEmail,
      subject,
      text: `Your one-time code is ${otp}. It expires in ${OTP_EXPIRY_MINUTES} minutes.`,
    });
  } catch (error) {
    console.error(`Email delivery failed: ${error.name || 'Error'}`);
    const deliveryError = new Error('Email delivery is temporarily unavailable');
    deliveryError.statusCode = 503;
    throw deliveryError;
  }
};

const createVerificationOtp = async (user) => {
  const otp = createOtp();
  user.emailVerificationOtpHash = await hashOtp(otp);
  user.emailVerificationOtpExpiresAt = getOtpExpiry();
  await user.save();
  await sendOtpEmail(user.userEmail, 'Verify your Flood Alert account', otp);
};

const registerUser = async (req, res) => {
  const { userName, userEmail, userPassword, userPhoneNumber, userAddress } = req.body;
  const existingUser = await User.findOne({
    $or: [{ userEmail }, { userName }, { userPhoneNumber }],
  });

  if (existingUser) {
    return res.status(409).json({ message: 'Email, username or phone number is already in use' });
  }

  await User.create({
    userName,
    userEmail,
    userPassword: await bcrypt.hash(userPassword, 12),
    userPhoneNumber,
    userAddress,
    isVerified: true,
  });

  return res.status(201).json({
    message: 'Registration successful. You can now log in.',
  });
};

const verifyEmail = async (req, res) => {
  const { userEmail, otp } = req.body;
  const user = await User.findOne({ userEmail }).select(
    '+emailVerificationOtpHash +emailVerificationOtpExpiresAt'
  );

  if (!user || user.isVerified || !user.emailVerificationOtpHash) {
    return res.status(400).json({ message: 'Invalid or expired verification code' });
  }

  const isExpired = !user.emailVerificationOtpExpiresAt
    || user.emailVerificationOtpExpiresAt.getTime() <= Date.now();
  const isValid = !isExpired && await bcrypt.compare(otp, user.emailVerificationOtpHash);
  if (!isValid) {
    return res.status(400).json({ message: 'Invalid or expired verification code' });
  }

  user.isVerified = true;
  user.emailVerificationOtpHash = undefined;
  user.emailVerificationOtpExpiresAt = undefined;
  await user.save();

  return res.status(200).json({ message: 'Email verified. You can now log in.' });
};

const resendVerification = async (req, res) => {
  const user = await User.findOne({ userEmail: req.body.userEmail });
  if (user && !user.isVerified) {
    await createVerificationOtp(user);
  }

  return res.status(200).json({
    message: 'If an unverified account exists, a verification code has been sent.',
  });
};

const loginUser = async (req, res) => {
  const { userEmail, userPassword } = req.body;
  const user = await User.findOne({ userEmail }).select('+userPassword');

  if (!user || !(await bcrypt.compare(userPassword, user.userPassword))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const expiresIn = getJwtExpiresIn();
  const token = jwt.sign({ sub: user._id.toString() }, getJwtSecret(), { expiresIn });

  return res.status(200).json({
    message: 'Login successful',
    token,
    tokenType: 'Bearer',
    expiresIn,
    user: {
      id: user._id.toString(),
      userName: user.userName,
      userEmail: user.userEmail,
      userRole: user.userRole,
    },
  });
};

const forgotPassword = async (req, res) => {
  const user = await User.findOne({ userEmail: req.body.userEmail }).select(
    '+passwordResetOtpHash +passwordResetOtpExpiresAt'
  );

  if (user && user.isVerified) {
    const otp = createOtp();
    user.passwordResetOtpHash = await hashOtp(otp);
    user.passwordResetOtpExpiresAt = getOtpExpiry();
    await user.save();

    try {
      await sendOtpEmail(user.userEmail, 'Flood Alert password reset', otp);
    } catch (error) {
      user.passwordResetOtpHash = undefined;
      user.passwordResetOtpExpiresAt = undefined;
      await user.save();
      throw error;
    }
  }

  return res.status(200).json({
    message: 'If a verified account exists, password reset instructions have been sent.',
  });
};

const resetPassword = async (req, res) => {
  const { userEmail, otp, newPassword } = req.body;
  const user = await User.findOne({ userEmail }).select(
    '+passwordResetOtpHash +passwordResetOtpExpiresAt'
  );

  if (!user || !user.isVerified || !user.passwordResetOtpHash) {
    return res.status(400).json({ message: 'Invalid or expired password reset code' });
  }

  const isExpired = !user.passwordResetOtpExpiresAt
    || user.passwordResetOtpExpiresAt.getTime() <= Date.now();
  const isValid = !isExpired && await bcrypt.compare(otp, user.passwordResetOtpHash);
  if (!isValid) {
    return res.status(400).json({ message: 'Invalid or expired password reset code' });
  }

  user.userPassword = await bcrypt.hash(newPassword, 12);
  user.passwordResetOtpHash = undefined;
  user.passwordResetOtpExpiresAt = undefined;
  await user.save();

  return res.status(200).json({ message: 'Password reset successful. Please log in.' });
};

const getCurrentUser = async (req, res) => {
  const user = await User.findById(req.user.id).select(
    'userName userEmail userPhoneNumber userAddress userRole isVerified createdAt updatedAt'
  );

  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  return res.status(200).json({ user });
};

module.exports = {
  registerUser,
  loginUser,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getCurrentUser,
};
