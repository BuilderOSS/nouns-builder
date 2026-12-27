/**
 * API routes that run a BotID check.
 *
 * The browser only attaches BotID headers to requests listed here, and
 * `withBotCheck` treats a request without them as a bot. A route must therefore
 * be in this list and use `withBotCheck`, or neither. `botProtection.test.ts`
 * enforces that.
 */
export const BOT_PROTECTED_ROUTES = [
  { path: '/api/ai/generateTxSummary', method: 'POST' },
  { path: '/api/pinata/generate-jwt', method: 'POST' },
  { path: '/api/pinata/pin-cid', method: 'POST' },
  { path: '/api/pinata/pin-json', method: 'POST' },
  { path: '/api/pinata/upload-url', method: 'POST' },
  { path: '/api/safe/propose', method: 'POST' },
  { path: '/api/simulate', method: 'POST' },
  { path: '/api/siwe/verify', method: 'POST' },
  { path: '/api/uniswap/swap', method: 'POST' },
]
