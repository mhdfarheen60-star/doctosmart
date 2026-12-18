const { AppError, sendError } = require('../utils/responseHandler');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = 500;
  let message = 'Internal server error';
  let error = 'An unexpected error occurred';

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.publicMessage;
    error = err.publicError;
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON in request body';
    error = 'The request body contains malformed JSON';
  } else if (err?.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body too large';
    error = 'The request body exceeds the allowed size';
  }

  // Server-side logging only: never log request headers, credentials or stack traces to clients.
  const logLine = `[error] ${req.method} ${req.path} -> ${statusCode}: ${err?.message || 'Unknown error'}`;
  if (statusCode >= 500) {
    console.error(logLine);
  } else {
    console.warn(logLine);
  }

  return sendError(res, { statusCode, message, error });
}

module.exports = errorHandler;
