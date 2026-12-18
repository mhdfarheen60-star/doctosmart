const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const patientRoutes = require('./routes/patientRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const { sendError } = require('./utils/responseHandler');

const app = express();

app.disable('x-powered-by');

// Security headers.
app.use(helmet());

// Only the configured frontend origin may call the API from a browser.
// Requests without an Origin header (Postman, server-to-server) are unaffected.
app.use(
  cors({
    origin: env.clientUrl,
    methods: ['GET'],
    allowedHeaders: ['Accept', 'Content-Type'],
  }),
);

app.use(express.json({ limit: '10kb' }));

// Morgan logs the request line/status only; headers (including Authorization) are never logged.
app.use(
  morgan(env.nodeEnv === 'production' ? 'combined' : 'dev', {
    skip: () => env.nodeEnv === 'test',
  }),
);

// Friendly root route so opening the server URL in a browser/Postman is informative.
app.get('/', (req, res) =>
  res.status(200).json({
    success: true,
    message: 'Patient Management API is running',
    endpoints: {
      health: 'GET /api/health',
      patients: 'GET /api/patients?user_id=1&clinic_id=1&page_no=0',
    },
  }),
);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) =>
    sendError(res, {
      statusCode: 429,
      message: 'Too many requests',
      error: 'Rate limit exceeded. Please try again later.',
    }),
});

app.use('/api', apiLimiter);
app.use('/api', patientRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
