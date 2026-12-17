const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const scenarioRoutes = require('./routes/scenarios');
const incidentRoutes = require('./routes/incidents');
const toolRoutes = require('./routes/tools');
const scoreRoutes = require('./routes/scores');
const { authMiddleware } = require('./middleware/auth');
const { requireCsrf } = require('./middleware/csrf');
const errorHandler = require('./middleware/errorHandler');
const { corsOriginChecker, isProduction } = require('./config/security');

function jsonRateLimit(message, max) {
  return rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (req, res) => res.status(429).json({ success: false, message }),
  });
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (isProduction()) {
    app.set('trust proxy', 1);
  }

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));
  app.use(helmet({
    contentSecurityPolicy: isProduction() ? undefined : false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(cors({
    origin: corsOriginChecker(),
    credentials: true,
  }));
  app.use(morgan('combined', { skip: () => process.env.NODE_ENV === 'test' }));

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || 'development',
    });
  });

  // Global API rate limit (per-IP, in-memory per process).
  app.use('/api', jsonRateLimit('Too many requests from this IP, please try again later.', 300));

  // CSRF protection for every state-changing API request.
  app.use('/api', requireCsrf);

  // Tighter rate limit for credential endpoints.
  const authLimiter = jsonRateLimit('Too many authentication attempts, please try again later.', 20);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register', authLimiter);
  app.use('/api/auth/demo', jsonRateLimit('Too many demo sessions from this IP, please try again later.', 10));
  app.use('/api/auth/refresh', authLimiter);

  app.use('/api/auth', authRoutes);
  app.use('/api/users', authMiddleware, userRoutes);
  app.use('/api/scenarios', authMiddleware, scenarioRoutes);
  app.use('/api/incidents', authMiddleware, incidentRoutes);
  app.use('/api/tools', authMiddleware, toolRoutes);
  app.use('/api/scores', authMiddleware, scoreRoutes);

  if (!isProduction()) {
    const swaggerUi = require('swagger-ui-express');
    const { buildOpenApiSpec } = require('./config/openapi');
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(buildOpenApiSpec(process.env.PORT)));
  }

  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
  });
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
module.exports.createApp = createApp;
