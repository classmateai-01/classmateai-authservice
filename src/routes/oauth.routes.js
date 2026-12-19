const express = require('express');
const router = express.Router();
const passport = require('../config/passport');
const { handleCallback, handleFailure } = require('../controllers/oauth.controller');
const { resolveFrontendUrl, getDefaultFrontendUrl } = require('../utils/frontendUrl');

/**
 * Persist the caller's frontend origin on the OAuth session so the callback
 * can redirect back to the same port/host the user started from.
 */
const stashReturnTo = (req, _res, next) => {
  const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo.trim() : '';
  const resolved = resolveFrontendUrl(returnTo || undefined);
  // Only stash when it was explicitly provided & allowed
  if (returnTo && resolved === returnTo) {
    req.session.oauthReturnTo = returnTo;
  } else if (!req.session.oauthReturnTo) {
    req.session.oauthReturnTo = getDefaultFrontendUrl();
  }
  // Persist before Passport redirects to Google — otherwise a different
  // Cloud Run instance (or a race) may lose the return origin.
  req.session.save((err) => {
    if (err) return next(err);
    next();
  });
};

/**
 * GET /auth/google
 *
 * Initiates the Google OAuth2 consent flow.
 * Redirects the user's browser to Google's authorization endpoint.
 * Scopes requested: profile (name, photo) + email.
 * Optional query: ?returnTo=<frontend origin> — must be an allowed origin.
 */
router.get(
  '/google',
  stashReturnTo,
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    prompt: 'select_account', // Always show the account picker (allows switching accounts)
  })
);

/**
 * GET /auth/callback
 *
 * Google redirects the browser here after the user grants or denies consent.
 *
 * On success  → passport runs the GoogleStrategy verify callback (upserts user in DB)
 *               → handleCallback issues JWT and redirects to the frontend
 * On failure  → handleFailure redirects to the frontend login page with an error param
 */
router.get(
  '/callback',
  passport.authenticate('google', {
    failureRedirect: '/auth/failure', // Handled by the route below
    session: true,                    // Session used only during this handshake
  }),
  handleCallback
);

/**
 * GET /auth/failure
 *
 * Internal redirect target when Google auth fails.
 * Redirects the browser to the frontend login page with an error code.
 */
router.get('/failure', handleFailure);

module.exports = router;
