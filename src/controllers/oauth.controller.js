const { generateAccessToken, generateRefreshToken } = require('../utils/jwt');
const { resolveFrontendUrl } = require('../utils/frontendUrl');

/**
 * Resolve the post-OAuth frontend origin.
 * Prefer the origin the user started from (stored on the session as
 * oauthReturnTo) so a Vite port mismatch cannot bounce them to a different
 * host after Google sign-in. Falls back to FRONTEND_URL.
 */
const frontendUrlFor = (req) =>
  resolveFrontendUrl(req.session?.oauthReturnTo);

/**
 * OAuth Callback Handler
 *
 * Called after Passport successfully authenticates the user via Google.
 * req.user is populated by passport.deserializeUser (the sanitized DB record).
 *
 * Steps:
 *  1. Generate short-lived access token + long-lived refresh token
 *  2. Destroy the ephemeral OAuth session (we are JWT-based; session no longer needed)
 *  3. Redirect the browser to the frontend with tokens in the query string
 *     The frontend should extract the tokens immediately and remove them from the URL.
 */
const handleCallback = (req, res) => {
  try {
    const user = req.user;
    const frontendURL = frontendUrlFor(req);

    if (!user) {
      return res.redirect(`${frontendURL}/?error=auth_failed`);
    }

    // Generate JWT pair
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Destroy the short-lived OAuth session
    req.session.destroy((err) => {
      if (err) {
        console.error('[OAuth] Session destroy error (non-fatal):', err.message);
      }
      // Clear the session cookie so the browser doesn't keep it
      res.clearCookie('connect.sid');

      const redirectURL = `${frontendURL}/?token=${encodeURIComponent(accessToken)}&refreshToken=${encodeURIComponent(refreshToken)}`;

      return res.redirect(redirectURL);
    });
  } catch (err) {
    console.error('[OAuth] handleCallback error:', err.message);
    const frontendURL = frontendUrlFor(req);
    return res.redirect(`${frontendURL}/?error=server_error`);
  }
};

/**
 * OAuth Failure Handler
 *
 * Called when Google authentication fails (e.g. user denied consent,
 * or passport strategy throws an error).
 */
const handleFailure = (req, res) => {
  const frontendURL = frontendUrlFor(req);
  return res.redirect(`${frontendURL}/?error=google_auth_failed`);
};

module.exports = { handleCallback, handleFailure };
