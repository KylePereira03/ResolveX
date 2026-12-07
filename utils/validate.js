// Small shared helpers for validating request input.

const MAX_INT4 = 2147483647; // largest value a Postgres INT / SERIAL column can hold
const BCRYPT_MAX_BYTES = 72; // bcrypt ignores everything past this many bytes
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Request values can be arrays or objects (e.g. ?search=a&search=b), so string methods
// must never be called on them directly. Anything that isn't a plain string becomes ''.
function asString(value) {
  return typeof value === 'string' ? value : '';
}

// Parse a positive whole number, or return null. Rejects '12abc', '-3', '1e3', '' and huge values.
function toPositiveInt(value) {
  const s = asString(value).trim();
  if (!/^\d{1,10}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_INT4 ? n : null;
}

// For router.param('id', validateIdParam): a malformed id gets a 404 instead of
// reaching Postgres and causing an "invalid input syntax for type integer" 500.
function validateIdParam(req, res, next, id) {
  if (toPositiveInt(id) === null) {
    return res.status(404).render('error', {
      title: 'Not Found',
      message: 'The page you are looking for does not exist.',
    });
  }
  next();
}

function isValidEmail(email) {
  return EMAIL_PATTERN.test(email);
}

function passwordTooLong(password) {
  return Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES;
}

module.exports = { asString, toPositiveInt, validateIdParam, isValidEmail, passwordTooLong };
