const { sendError } = require('../utils/responseHandler');

function notFound(req, res) {
  return sendError(res, {
    statusCode: 404,
    message: 'Route not found',
    error: `Cannot ${req.method} ${req.path}`,
  });
}

module.exports = notFound;
