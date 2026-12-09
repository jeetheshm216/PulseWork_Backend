const logger = require('../utils/logger');

function errorHandler(err, req, res, _next) {
  logger.error(err.message || 'Unhandled server error', {
    action: 'API_ERROR',
    endpoint: `${req.method} ${req.originalUrl}`,
    user: req.user?._id?.toString() || 'anonymous',
    stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
  });

  if (err.name === 'MulterError') {
    return res.status(400).json({ message: err.message });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    message: err.message || 'Internal server error',
  });
}

module.exports = errorHandler;
