const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Alert = require('../models/alertModel');
const Location = require('../models/locationModel');
const User = require('../models/userModel');
const { getJwtSecret } = require('../config/auth');
const { locationSubscriptionSchema } = require('../validation/socketSchemas');
const { presentAlert } = require('../services/alertPresentation');

const createSocketError = (code, message) => {
  const error = new Error(message);
  error.data = { code };
  return error;
};

const getHandshakeToken = (socket) => {
  const authToken = socket.handshake.auth && socket.handshake.auth.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim();
  }

  const authorization = socket.handshake.headers.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme && scheme.toLowerCase() === 'bearer' && token) {
    return token;
  }
  return null;
};

const authenticateSocket = async (socket, next) => {
  const token = getHandshakeToken(socket);
  if (!token) {
    socket.data.userId = null;
    socket.data.userRole = null;
    return next();
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      socket.data.userId = null;
      socket.data.userRole = null;
      return next();
    }
    console.error(`Socket authentication configuration failed: ${error.name || 'Error'}`);
    return next(createSocketError('AUTH_UNAVAILABLE', 'Authentication is unavailable'));
  }

  if (
    typeof payload === 'string'
    || typeof payload.sub !== 'string'
    || !mongoose.Types.ObjectId.isValid(payload.sub)
  ) {
    socket.data.userId = null;
    socket.data.userRole = null;
    return next();
  }

  try {
    const user = await User.findById(payload.sub).select('_id userRole');
    if (!user) {
      socket.data.userId = null;
      socket.data.userRole = null;
      return next();
    }

    socket.data.userId = user._id.toString();
    socket.data.userRole = user.userRole;
    return next();
  } catch (error) {
    console.error(`Socket account lookup failed: ${error.name || 'Error'}`);
    return next(createSocketError('AUTH_UNAVAILABLE', 'Authentication is unavailable'));
  }
};

const respondToSubscription = (socket, acknowledgment, result) => {
  if (typeof acknowledgment === 'function') {
    acknowledgment(result);
  } else {
    socket.emit('location:subscription_result', result);
  }
};

const createSocketServer = (httpServer, allowedOrigins) => {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: false,
    },
  });

  io.use(authenticateSocket);
  io.on('connection', (socket) => {
    if (socket.data.userId) socket.join(`user:${socket.data.userId}`);
    if (socket.data.userRole === 'admin') {
      socket.join('admins');
    }
    if (socket.data.userId) socket.join('chat:public');
    socket.join('alerts:public');
    socket.emit('connection:ready', {
      userId: socket.data.userId || null,
      serverTime: new Date(),
    });

    socket.on('location:subscribe', async (payload, acknowledgment) => {
      const parsed = locationSubscriptionSchema.safeParse(payload);
      if (!parsed.success) {
        return respondToSubscription(socket, acknowledgment, {
          ok: false,
          status: 400,
          message: 'Invalid location subscription',
          errors: parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        });
      }

      const locationId = parsed.data.locationId.toLowerCase();
      const subscriptions = socket.data.locationSubscriptions || [];
      const wasSubscribed = subscriptions.includes(locationId);
      if (!wasSubscribed && subscriptions.length >= 20) {
        return respondToSubscription(socket, acknowledgment, {
          ok: false,
          status: 429,
          message: 'A maximum of 20 location subscriptions is allowed',
        });
      }

      try {
        const exists = await Location.exists({ _id: locationId });
        if (!exists) {
          if (wasSubscribed) {
            await socket.leave(`location:${locationId}`);
            socket.data.locationSubscriptions = subscriptions.filter(
              (subscriptionId) => subscriptionId !== locationId
            );
          }
          return respondToSubscription(socket, acknowledgment, {
            ok: false,
            status: 404,
            message: 'Location not found',
          });
        }

        await socket.join(`location:${locationId}`);
        if (!subscriptions.includes(locationId)) {
          socket.data.locationSubscriptions = [...subscriptions, locationId];
        }

        const serverTime = new Date();
        const alerts = await Alert.find({
          locationId,
          status: 'active',
          expiresAt: { $gt: serverTime },
        })
          .sort({ generatedAt: -1 })
          .limit(25)
          .populate('locationId', 'locationName district province riverName')
          .lean();

        socket.emit('alerts:snapshot', {
          locationId,
          alerts: alerts.map(presentAlert),
          serverTime,
        });
        return respondToSubscription(socket, acknowledgment, { ok: true, locationId });
      } catch (error) {
        if (!wasSubscribed) {
          await socket.leave(`location:${locationId}`);
          socket.data.locationSubscriptions = subscriptions.filter(
            (subscriptionId) => subscriptionId !== locationId
          );
        }
        console.error(`Socket location subscription failed: ${error.name || 'Error'}`);
        return respondToSubscription(socket, acknowledgment, {
          ok: false,
          status: 503,
          message: 'Location alerts are temporarily unavailable',
        });
      }
    });

    socket.on('location:unsubscribe', (payload, acknowledgment) => {
      const parsed = locationSubscriptionSchema.safeParse(payload);
      if (!parsed.success) {
        return respondToSubscription(socket, acknowledgment, {
          ok: false,
          status: 400,
          message: 'Invalid location subscription',
        });
      }

      const locationId = parsed.data.locationId.toLowerCase();
      socket.data.locationSubscriptions = (
        socket.data.locationSubscriptions || []
      ).filter((subscriptionId) => subscriptionId !== locationId);
      socket.leave(`location:${locationId}`);
      return respondToSubscription(socket, acknowledgment, { ok: true, locationId });
    });
  });

  return io;
};

module.exports = createSocketServer;
