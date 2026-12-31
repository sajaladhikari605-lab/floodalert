
require('dotenv').config();

const express = require('express');
const http = require('http');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const dns = require('dns');

const app = express();

// DNS configuration
dns.setServers(['8.8.8.8', '1.1.1.1']);

// Database connection
const connectDB = require('./src/config/db');

// Services
const startFloodDataScheduler = require('./src/services/floodDataScheduler');
const createSocketServer = require('./src/socket/socketServer');

const {
    setSocketServer,
    clearSocketServer,
} = require('./src/services/realtimeNotificationService');

// Middleware
const requestLogger = require('./src/middleware/requestLogger');
const errorMiddleware = require('./src/middleware/errorMiddleware');

// Routes
const authRoutes = require('./src/routes/auth/authRoutes');
const alertRoutes = require('./src/routes/global/alertRoutes');
const reportRoutes = require('./src/routes/user/reportRoutes');
const chatRoutes = require('./src/routes/user/chatRoutes');
const adminRoutes = require('./src/routes/admin/adminRoutes');
const locationRoutes = require('./src/routes/global/locationRoutes');
const monitoringRoutes = require('./src/routes/global/monitoringRoutes');
const notificationRoutes = require('./src/routes/user/notificationRoutes');

// CORS configuration
const developmentOrigins = process.env.NODE_ENV === 'production'
    ? []
    : [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
    ];

const capacitorOrigins = [
    'http://localhost',
    'https://localhost',
    'capacitor://localhost',
];

const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

const allowAnyOrigin = (
    process.env.NODE_ENV === 'production' &&
    configuredOrigins.length === 0
);

if (allowAnyOrigin) {
    console.warn(
        'CORS_ORIGINS is not configured; allowing requests from any origin.'
    );
}

const allowedOrigins = [
    ...new Set([
        ...developmentOrigins,
        ...capacitorOrigins,
        ...configuredOrigins,
    ]),
];

// Security middleware
app.use(helmet());
app.use(requestLogger);

// Prevent API response caching
app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
        res.set('Cache-Control', 'no-store');
    }
    next();
});

// CORS middleware
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowAnyOrigin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        console.warn('Blocked CORS origin:', origin);
        return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
}));

// Body parsers
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({
    extended: true,
    limit: '100kb',
}));

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/notifications', notificationRoutes);

// Health check
app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store');

    const databaseReady = mongoose.connection.readyState === 1;

    return res.status(databaseReady ? 200 : 503).json({
        status: databaseReady ? 'ok' : 'unavailable',
        server: 'running',
        database: databaseReady ? 'connected' : 'disconnected',
        serverTime: new Date(),
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found',
    });
});

// Global error handler
app.use(errorMiddleware);

// Server configuration
const PORT = process.env.PORT || 5000;

let server;
let io;
let stopFloodDataScheduler;

const startServer = async () => {
    try {
        // Connect MongoDB first
        await connectDB();

        // Create HTTP server
        server = http.createServer(app);

        // Initialize Socket.IO
        io = createSocketServer(
            server,
            allowAnyOrigin ? true : allowedOrigins
        );
        setSocketServer(io);

        // Start flood monitoring scheduler
        stopFloodDataScheduler = startFloodDataScheduler();

        // Listen on Render's assigned port
        await new Promise((resolve, reject) => {
            server.once('error', reject);

            server.listen(PORT, '0.0.0.0', () => {
                server.removeListener('error', reject);
                console.log(
                    `Server is listening on 0.0.0.0:${PORT}`
                );
                resolve();
            });
        });

        console.log('Nepal Flood Alert backend started successfully');

        return server;

    } catch (error) {
        console.error('SERVER STARTUP FAILED');
        console.error('Error name:', error.name);
        console.error('Error message:', error.message);
        console.error('Error stack:', error.stack);

        if (io) {
            io.close();
            clearSocketServer();
        }

        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect().catch(() => {});
        }

        throw error;
    }
};

// Graceful shutdown
const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down server...`);

    try {
        if (stopFloodDataScheduler) {
            stopFloodDataScheduler();
        }

        if (io) {
            await new Promise(resolve => io.close(resolve));
            clearSocketServer();
        }

        if (server && server.listening) {
            await new Promise(resolve => server.close(resolve));
        }

        await mongoose.disconnect();

        console.log('Server shutdown completed');
        process.exit(0);

    } catch (error) {
        console.error('Shutdown error:', error.message);
        process.exit(1);
    }
};

// Start application
if (require.main === module) {
    startServer().catch(error => {
        console.error('APPLICATION FAILED TO START:', error.message);
        process.exit(1);
    });

    process.once('SIGINT', () => shutdown('SIGINT'));
    process.once('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = app;
