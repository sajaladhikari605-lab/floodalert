require('dotenv').config();

const express = require('express');
const http = require('http');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const app = express();

// dns
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);

// importing the database connection
const connectDB = require('./src/config/db');
const startFloodDataScheduler = require('./src/services/floodDataScheduler');
const createSocketServer = require('./src/socket/socketServer');
const requestLogger = require('./src/middleware/requestLogger');
const {
    setSocketServer,
    clearSocketServer,
} = require('./src/services/realtimeNotificationService');

// middlewares
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(helmet());
app.use(requestLogger);
app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
        res.set('Cache-Control', 'no-store');
    }
    next();
});
app.use(cors({
    origin(origin, callback) {
        callback(null, !origin || allowedOrigins.includes(origin));
    },
    credentials: true,
}));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// routes here
const authRoutes = require('./src/routes/auth/authRoutes')
app.use('/api/auth', authRoutes);
const alertRoutes = require('./src/routes/global/alertRoutes');
app.use('/api/alerts', alertRoutes);
const reportRoutes = require('./src/routes/user/reportRoutes');
app.use('/api/reports', reportRoutes);
const chatRoutes = require('./src/routes/user/chatRoutes');
app.use('/api/chat', chatRoutes);
const adminRoutes = require('./src/routes/admin/adminRoutes');
app.use('/api/admin', adminRoutes);
const locationRoutes = require('./src/routes/global/locationRoutes');
app.use('/api/locations', locationRoutes);
const monitoringRoutes = require('./src/routes/global/monitoringRoutes');
app.use('/api/monitoring', monitoringRoutes);
const notificationRoutes = require('./src/routes/user/notificationRoutes');
app.use('/api/notifications', notificationRoutes);

app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const databaseReady = mongoose.connection.readyState === 1;
    return res.status(databaseReady ? 200 : 503).json({
        status: databaseReady ? 'ok' : 'unavailable',
        database: databaseReady ? 'connected' : 'disconnected',
        serverTime: new Date(),
    });
});

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use(require('./src/middleware/errorMiddleware'));

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    await connectDB();
    const server = http.createServer(app);
    const io = createSocketServer(server, allowedOrigins);
    setSocketServer(io);
    const stopFloodDataScheduler = startFloodDataScheduler();
    server.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });

    const shutdown = () => {
        stopFloodDataScheduler();
        io.close(() => {
            clearSocketServer();
            mongoose.disconnect().catch((error) => {
                console.error(`MongoDB shutdown failed: ${error.name || 'Error'}`);
                process.exitCode = 1;
            });
        });
    };

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    return server;
};

if (require.main === module) {
    startServer().catch((error) => {
        console.error(`Server startup failed: ${error.name || 'Error'}`);
        process.exitCode = 1;
    });
}

module.exports = app;