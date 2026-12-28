/**
 * API routes that run a BotID check.
 *
 * The browser only attaches BotID headers to requests listed here, and
 * `withBotCheck` treats a request without them as a bot. A route must therefore
 * be in this list and use `withBotCheck`, or neither. `botProtection.test.ts`
 * enforces that.
 *
 * Call these routes with `fetch`, not axios: `initBotProtection` can only recover
 * from a failed BotID script for `fetch` requests.
 *
 * Sign-in (`/api/siwe/verify`) is left out on purpose. If BotID's script is blocked
 * or down, protected requests can't be sent, and that must never stop sign-in.
 */
export const BOT_PROTECTED_ROUTES = [
  { path: '/api/ai/generateTxSummary', method: 'POST' },
  { path: '/api/pinata/generate-jwt', method: 'POST' },
  { path: '/api/pinata/pin-cid', method: 'POST' },
  { path: '/api/pinata/pin-json', method: 'POST' },
  { path: '/api/pinata/upload-url', method: 'POST' },
  { path: '/api/safe/propose', method: 'POST' },
  { path: '/api/simulate', method: 'POST' },
  { path: '/api/uniswap/swap', method: 'POST' },
]

const message =
  "We couldn't confirm you're not a bot. Reload the page, pause any ad blocker, and try again."

/** Body of the 403 for a failed check. Shared packages match on `code`. */
export const BOT_CHECK_FAILED = { code: 'BOT_CHECK_FAILED', error: message, message }
