import { checkBotId } from 'botid/server'
import type { NextApiRequest, NextApiResponse } from 'next'

const CHECK_TIMEOUT_MS = 3000

const withTimeout = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Rejects automated requests using Vercel BotID (free "basic" check).
 *
 * Routes using this must also be listed in `BOT_PROTECTED_ROUTES`, otherwise real
 * users are rejected too. Put it innermost, so that requests failing the cheaper
 * auth and origin checks never reach BotID.
 *
 * Set `BOTID_ENFORCE=false` to log detections without blocking. If BotID itself
 * fails, the request goes through: rate limits and auth still apply, and an outage
 * must not lock everyone out of signing in.
 */
export function withBotCheck<T extends (...args: any[]) => any>(handler: T): T {
  return (async (req: NextApiRequest, res: NextApiResponse, ...args: unknown[]) => {
    let isBot = false

    // Other methods carry no BotID headers. Handlers answer them with a 405.
    if (req.method === 'POST') {
      try {
        const result = await withTimeout(
          checkBotId({
            advancedOptions: { checkLevel: 'basic', headers: req.headers },
          }),
          CHECK_TIMEOUT_MS
        )
        isBot = result.isBot
      } catch (error) {
        console.error('BotID check failed, allowing request:', error)
      }
    }

    if (isBot) {
      const enforce = process.env.BOTID_ENFORCE !== 'false'
      console.warn('BotID detected a bot', {
        route: req.url?.split('?')[0],
        blocked: enforce,
      })

      if (enforce) {
        const message =
          'This request looked automated and was blocked. Please reload the page and try again.'
        return res.status(403).json({ error: message, message })
      }
    }

    return handler(req, res, ...args)
  }) as T
}
