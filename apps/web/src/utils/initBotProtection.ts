import { initBotId } from 'botid/client/core'
import { BOT_CHECK_FAILED, BOT_PROTECTED_ROUTES } from 'src/constants/botProtectedRoutes'

export const CHALLENGE_TIMEOUT_MS = 10_000

const ON_SEND = Symbol('onSend')

type TrackedInit = RequestInit & { [ON_SEND]?: () => void }

const isProtected = (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : undefined
  const url = new URL(request?.url ?? String(input), location.href)
  const method = (init?.method ?? request?.method ?? 'GET').toUpperCase()

  return (
    url.origin === location.origin &&
    BOT_PROTECTED_ROUTES.some((r) => r.path === url.pathname && r.method === method)
  )
}

/**
 * Starts BotID and limits how long a request can wait for it.
 *
 * BotID replaces `window.fetch` with a version that loads a challenge script before
 * sending a protected request. If that script is blocked or fails, the request is
 * never sent, and later ones wait forever. Here such a request is answered with the
 * same 403 the server gives a bot, so callers have one failure to handle.
 *
 * `ON_SEND` travels through BotID on the request options, which tells us when BotID
 * is done and the request really goes out. The time limit covers only that wait.
 */
export function initBotProtection() {
  const nativeFetch = window.fetch

  window.fetch = async (input, init?: TrackedInit) => {
    const { [ON_SEND]: onSend, ...rest } = init ?? {}
    if (!onSend) return nativeFetch.call(window, input, init)

    onSend()
    return nativeFetch.call(window, input, rest)
  }

  // Does nothing under `next dev`.
  initBotId({ protect: BOT_PROTECTED_ROUTES })

  const botIdFetch = window.fetch

  window.fetch = (input, init?: TrackedInit) => {
    // BotID can call `window.fetch` again for a request that is already tracked.
    if (init?.[ON_SEND] || !isProtected(input, init)) return botIdFetch(input, init)

    return new Promise<Response>((resolve, reject) => {
      // Like `fetch`, let an explicit `signal: null` override the one on a Request.
      const signal =
        init?.signal === undefined && input instanceof Request
          ? input.signal
          : init?.signal
      let state: 'waiting' | 'sent' | 'abandoned' = 'waiting'

      const stopWaiting = (next: 'sent' | 'abandoned') => {
        state = next
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
      }

      const onAbort = () => {
        stopWaiting('abandoned')
        reject(signal?.reason)
      }

      const fail = () => {
        stopWaiting('abandoned')
        console.error('BotID did not load, request not sent')
        // BotID never reloads a script tag that is already there, so remove the
        // failed one to give the next attempt a chance.
        document.querySelector('script[src*="/a-4-a/c.js"]')?.remove()
        resolve(
          new Response(JSON.stringify(BOT_CHECK_FAILED), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          })
        )
      }

      const timer = setTimeout(fail, CHALLENGE_TIMEOUT_MS)

      if (signal?.aborted) return onAbort()
      signal?.addEventListener('abort', onAbort)

      const onSend = () => {
        // The caller was already told this request failed, so it must not go out.
        if (state === 'abandoned') throw new Error('Request abandoned')
        if (state === 'waiting') stopWaiting('sent')
      }

      const tracked: TrackedInit = { ...init, [ON_SEND]: onSend }
      botIdFetch(input, tracked).then(resolve, (error) => {
        if (state === 'waiting') fail()
        else reject(error)
      })
    })
  }
}
