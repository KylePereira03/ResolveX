const { rateLimit } = require('express-rate-limit');

const WINDOW_MINUTES = 15;
const MAX_FAILED_ATTEMPTS = 10;

// Limits failed login attempts per IP address. Successful logins don't count, so a real user
// is never locked out by their own good logins. `view` is the login page to show when blocked.
function loginLimiter(view) {
  return rateLimit({
    windowMs: WINDOW_MINUTES * 60 * 1000,
    limit: MAX_FAILED_ATTEMPTS,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).render(view, {
        message: {
          type: 'error',
          text: `Too many failed login attempts. Please wait ${WINDOW_MINUTES} minutes and try again.`,
        },
        formData: req.body,
      });
    },
  });
}

module.exports = { loginLimiter };
