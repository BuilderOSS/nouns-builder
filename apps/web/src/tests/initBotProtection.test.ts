import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CHALLENGE_TIMEOUT_MS, initBotProtection } from '../utils/initBotProtection'

// Runs the real BotID client. jsdom doesn't load scripts, so each test decides what
// happens to the challenge script.
const SCRIPT = 'script[src*="/a-4-a/c.js"]'
const nativeFetch = vi.fn()
const originalFetch = window.fetch

const getScript = () =>
  vi.waitFor(() => {
    const script = document.querySelector<HTMLScriptElement>(SCRIPT)
    if (!script) throw new Error('Challenge script not requested')
    return script
  })

const solveChallenge = async () => {
  const script = await getScript()
  ;(window as any).V_C.push(() => ({ b: 0, d: 0 }))
  script.onload?.(new Event('load'))
}

const post = (init?: RequestInit) => fetch('/api/simulate', { method: 'POST', ...init })

describe('initBotProtection', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    nativeFetch.mockReset().mockImplementation(async () => new Response('ok'))
    window.fetch = nativeFetch
    delete (window as any).V_C
    initBotProtection()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.querySelectorAll(SCRIPT).forEach((s) => s.remove())
    window.fetch = originalFetch
  })

  it('sends protected requests with BotID headers', async () => {
    const response = post({ body: '{}' })
    await solveChallenge()
    expect(await (await response).text()).toBe('ok')

    const [url, init] = nativeFetch.mock.calls[0]
    expect(url).toBe('/api/simulate')
    expect(init.body).toBe('{}')
    expect(new Headers(init.headers).has('x-is-human')).toBe(true)
    expect(Object.getOwnPropertySymbols(init)).toEqual([])
  })

  it('does not hold up sign-in or other requests', async () => {
    await fetch('/api/siwe/verify', { method: 'POST' })
    await fetch('/api/feed')
    expect(nativeFetch).toHaveBeenCalledTimes(2)
    expect(document.querySelector(SCRIPT)).toBeNull()
  })

  it('answers 403 when the script fails, then recovers on retry', async () => {
    const failed = post()
    ;(await getScript()).onerror?.(new Event('error'))
    const response = await failed
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: 'BOT_CHECK_FAILED' })
    expect(nativeFetch).not.toHaveBeenCalled()

    const retry = post()
    await solveChallenge()
    expect((await retry).status).toBe(200)
  })

  it('answers 403 when the script hangs, and never sends the request later', async () => {
    const pending = post()
    await getScript()
    await vi.advanceTimersByTimeAsync(CHALLENGE_TIMEOUT_MS)
    expect((await pending).status).toBe(403)
    ;(window as any).V_C.push(() => ({ b: 0, d: 0 }))
    await vi.advanceTimersByTimeAsync(100)
    expect(nativeFetch).not.toHaveBeenCalled()
  })

  it('does not time out a slow API response', async () => {
    nativeFetch.mockImplementation(
      () => new Promise((r) => setTimeout(() => r(new Response('slow')), 30_000))
    )
    const pending = post()
    await solveChallenge()
    await vi.waitFor(() => expect(nativeFetch).toHaveBeenCalled())
    await vi.advanceTimersByTimeAsync(30_000)
    expect(await (await pending).text()).toBe('slow')
  })

  it('can be aborted while waiting for the script', async () => {
    const controller = new AbortController()
    const pending = post({ signal: controller.signal })
    await getScript()
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('lets `signal: null` override an aborted signal on a Request', async () => {
    const url = new URL('/api/simulate', location.href)
    const request = new Request(url, { method: 'POST' })
    // Node's Request rejects jsdom's AbortSignal in its constructor.
    Object.defineProperty(request, 'signal', { value: AbortSignal.abort() })
    const response = fetch(request, { signal: null })
    await solveChallenge()
    expect((await response).status).toBe(200)
  })

  it('passes on network errors', async () => {
    nativeFetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const pending = post()
    const assertion = expect(pending).rejects.toThrow('Failed to fetch')
    await solveChallenge()
    await assertion
  })
})
