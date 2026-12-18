/**
 * Error type for expected, operational failures. Carries a safe public
 * message and a safe detail string that can be returned to the client.
 */
class AppError extends Error {
  constructor(statusCode, message, { error } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.publicMessage = message;
    this.publicError = error || message;
    this.isOperational = true;
  }
}

function sendSuccess(res, { statusCode = 200, message, data, pagination } = {}) {
  const body = { success: true, message, data };
  if (pagination !== undefined) body.pagination = pagination;
  return res.status(statusCode).json(body);
}

function sendError(res, { statusCode = 500, message = 'Internal server error', error = 'An unexpected error occurred' } = {}) {
  return res.status(statusCode).json({ success: false, message, error });
}

module.exports = { AppError, sendSuccess, sendError };
