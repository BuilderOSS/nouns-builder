import { readdirSync, readFileSync } from 'fs'
import type { NextApiRequest, NextApiResponse } from 'next'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { checkBotIdMock } = vi.hoisted(() => ({ checkBotIdMock: vi.fn() }))
vi.mock('botid/server', () => ({ checkBotId: checkBotIdMock }))

import { BOT_PROTECTED_ROUTES } from '../constants/botProtectedRoutes'
import { withBotCheck } from '../utils/api/botCheck'

const run = async (method = 'POST') => {
  const handler = vi.fn()
  const json = vi.fn()
  const status = vi.fn(() => ({ json }))
  const req = { method, headers: {}, url: '/api/test' } as unknown as NextApiRequest
  await withBotCheck(handler)(req, { status } as unknown as NextApiResponse, 'auth')
  return { handler, status }
}

describe('withBotCheck', () => {
  beforeEach(() => {
    vi.stubEnv('BOTID_ENFORCE', '')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    checkBotIdMock.mockReset()
  })

  it('passes humans through with the extra handler arguments', async () => {
    checkBotIdMock.mockResolvedValue({ isBot: false })
    const { handler, status } = await run()
    expect(handler).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'auth')
    expect(status).not.toHaveBeenCalled()
  })

  it('blocks bots', async () => {
    checkBotIdMock.mockResolvedValue({ isBot: true })
    const { handler, status } = await run()
    expect(handler).not.toHaveBeenCalled()
    expect(status).toHaveBeenCalledWith(403)
  })

  it('only logs bots when BOTID_ENFORCE is false', async () => {
    vi.stubEnv('BOTID_ENFORCE', 'false')
    checkBotIdMock.mockResolvedValue({ isBot: true })
    const { handler } = await run()
    expect(handler).toHaveBeenCalled()
    expect(console.warn).toHaveBeenCalled()
  })

  it('allows and logs the request when BotID returns no verdict', async () => {
    checkBotIdMock.mockResolvedValue({ isBot: undefined })
    const { handler } = await run()
    expect(handler).toHaveBeenCalled()
    expect(console.error).toHaveBeenCalled()
  })

  it('allows the request when BotID errors', async () => {
    checkBotIdMock.mockRejectedValue(new Error('down'))
    const { handler } = await run()
    expect(handler).toHaveBeenCalled()
  })

  it('allows the request when BotID hangs', async () => {
    vi.useFakeTimers()
    checkBotIdMock.mockReturnValue(new Promise(() => {}))
    const pending = run()
    await vi.advanceTimersByTimeAsync(3000)
    expect((await pending).handler).toHaveBeenCalled()
  })

  it('skips methods that carry no BotID headers', async () => {
    const { handler } = await run('GET')
    expect(handler).toHaveBeenCalled()
    expect(checkBotIdMock).not.toHaveBeenCalled()
  })
})

describe('BOT_PROTECTED_ROUTES', () => {
  it('matches the routes that use withBotCheck', () => {
    const root = path.resolve('src/pages')
    const checked = readdirSync(path.join(root, 'api'), { recursive: true })
      .map((file) => path.join('api', String(file)))
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) =>
        readFileSync(path.join(root, file), 'utf8').includes('withBotCheck(')
      )
      .map((file) => `/${file.replace(/(\/index)?\.tsx?$/, '')}`)

    expect(checked.sort()).toEqual(BOT_PROTECTED_ROUTES.map((r) => r.path).sort())
  })

  it('lists only POST, the method withBotCheck checks', () => {
    expect(BOT_PROTECTED_ROUTES.filter((r) => r.method !== 'POST')).toEqual([])
  })

  it('leaves out sign-in, which must work when BotID is blocked', () => {
    expect(BOT_PROTECTED_ROUTES.map((r) => r.path)).not.toContain('/api/siwe/verify')
  })
})
