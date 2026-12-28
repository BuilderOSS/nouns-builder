import { withTimeout } from '@buildeross/utils/withTimeout'
import { checkBotId } from 'botid/server'
import type { NextApiRequest, NextApiResponse } from 'next'
import { BOT_CHECK_FAILED } from 'src/constants/botProtectedRoutes'

const CHECK_TIMEOUT_MS = 3000

/**
 * Rejects automated requests using Vercel BotID (free "basic" check).
 *
 * Routes using this must also be listed in `BOT_PROTECTED_ROUTES`, otherwise real
 * users are rejected too. Put it innermost, so that requests failing the cheaper
 * auth and origin checks never reach BotID.
 *
 * Set `BOTID_ENFORCE=false` to log detections without blocking. If BotID itself
 * fails, the request goes through, because rate limits and auth still apply.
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
          CHECK_TIMEOUT_MS,
          'BotID check'
        )
        // botid ignores the HTTP status, so an API error arrives without a verdict.
        if (typeof result.isBot !== 'boolean') throw new Error('BotID gave no verdict')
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

      if (enforce) return res.status(403).json(BOT_CHECK_FAILED)
    }

    return handler(req, res, ...args)
  }) as T
}
