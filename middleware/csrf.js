const crypto = require('crypto');
const { asString } = require('../utils/validate');

// CSRF protection using a per-session token (the "synchronizer token" pattern).
//
// Every page gets `csrfToken` as a template variable. Every form that POSTs must send it back,
// either as a hidden `_csrf` field or, for multipart upload forms (whose body isn't parsed yet
// at this point), as a `?_csrf=` query parameter on the form action.
// A third-party site can't read the token, so it can't forge a valid POST.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function tokensMatch(supplied, expected) {
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  // timingSafeEqual throws on different lengths, so compare lengths first
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function csrfProtection(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;

  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const supplied =
    asString(req.body && req.body._csrf) ||
    asString(req.query._csrf) ||
    asString(req.get('x-csrf-token'));

  if (supplied && tokensMatch(supplied, req.session.csrfToken)) {
    return next();
  }

  res.status(403).render('error', {
    title: 'Request Blocked',
    message: 'Your session may have expired, or the form did not come from this site. Please go back, refresh the page and try again.',
  });
}

module.exports = csrfProtection;
