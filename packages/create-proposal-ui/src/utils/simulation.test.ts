import { CHAIN_ID } from '@buildeross/types'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { simulateTransactions } from './simulation'

const params = {
  tokenAddress: '0x0000000000000000000000000000000000000001',
  treasuryAddress: '0x0000000000000000000000000000000000000002',
  chainId: CHAIN_ID.BASE,
  calldatas: ['0x'],
  values: [10n],
  targets: ['0x0000000000000000000000000000000000000003'],
} as const

const simulate = () =>
  simulateTransactions(params as unknown as Parameters<typeof simulateTransactions>[0])

afterEach(() => vi.unstubAllGlobals())

describe('simulateTransactions', () => {
  it('posts hex values and returns the result', async () => {
    const result = { success: true, simulations: [] }
    const fetchMock = vi.fn().mockResolvedValue(Response.json(result))
    vi.stubGlobal('fetch', fetchMock)

    expect(await simulate()).toEqual(result)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).values).toEqual(['0xa'])
  })

  it("shows the server's error", async () => {
    const error = 'Reload the page'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ error }, { status: 403 }))
    )
    await expect(simulate()).rejects.toThrow(error)
  })

  it('reports non-JSON failures and network errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(new Response('oops', { status: 502 }))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    )
    await expect(simulate()).rejects.toThrow('Simulation failed')
    await expect(simulate()).rejects.toThrow('Unable to simulate transactions')
  })
})
