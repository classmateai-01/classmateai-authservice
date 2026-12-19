/**
 * Shared helpers for deciding which frontend origin is safe to redirect to
 * after OAuth (and for CORS allow-lists).
 */

const productionOrigins = [
  'https://classmateai.co.in',
  'https://www.classmateai.co.in',
];

const devOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
];

const getAllowedOrigins = () => {
  const envOrigins = [process.env.FRONTEND_URL, process.env.FRONTEND_URLS]
    .filter(Boolean)
    .flatMap((value) => value.split(','))
    .map((origin) => origin.trim())
    .filter(Boolean);

  return Array.from(
    new Set([
      ...envOrigins,
      ...productionOrigins,
      ...(process.env.NODE_ENV === 'production' ? [] : devOrigins),
    ])
  );
};

/** Default redirect target when no preferred origin is provided / allowed. */
const getDefaultFrontendUrl = () =>
  (process.env.FRONTEND_URL || 'http://localhost:3000').split(',')[0].trim();

/**
 * Pick a redirect origin. Prefer `preferred` only when it is in the allow-list
 * so an attacker cannot open-redirect via ?returnTo=.
 */
const resolveFrontendUrl = (preferred) => {
  if (preferred && getAllowedOrigins().includes(preferred)) {
    return preferred;
  }
  return getDefaultFrontendUrl();
};

module.exports = {
  getAllowedOrigins,
  getDefaultFrontendUrl,
  resolveFrontendUrl,
};
