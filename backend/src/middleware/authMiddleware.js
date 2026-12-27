const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/userModel');
const { getJwtSecret } = require('../config/auth');

const resolveAuthenticatedUser = async (req) => {
  const authorization = req.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return { user: null, message: 'Authentication required' };
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return { user: null, message: 'Invalid or expired access token' };
    }
    throw error;
  }

  if (
    typeof payload === 'string'
    || typeof payload.sub !== 'string'
    || !mongoose.Types.ObjectId.isValid(payload.sub)
  ) {
    return { user: null, message: 'Invalid access token' };
  }

  const user = await User.findById(payload.sub).select('_id userRole');
  if (!user) return { user: null, message: 'Account is unavailable' };

  return {
    user: {
      id: user._id.toString(),
      role: user.userRole,
    },
    message: null,
  };
};

const authenticate = async (req, res, next) => {
  try {
    const resolved = await resolveAuthenticatedUser(req);
    const user = resolved.user;
    if (!user) {
      return res.status(401).json({ message: resolved.message });
    }
    req.user = user;
  } catch (error) {
    return next(error);
  }
  return next();
};

const optionalAuthenticate = async (req, res, next) => {
  try {
    const resolved = await resolveAuthenticatedUser(req);
    req.user = resolved.user;
  } catch (error) {
    return next(error);
  }
  return next();
};

const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ message: 'Insufficient permissions' });
  }

  return next();
};

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorizeRoles,
};
