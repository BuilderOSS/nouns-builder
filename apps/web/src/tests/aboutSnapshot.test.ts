import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { PUBLIC_DEFAULT_CHAINS } from '@buildeross/constants/chains'
import type { NextApiRequest, NextApiResponse } from 'next'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('graphql-request', () => ({
  gql: (strings: TemplateStringsArray) => strings.join(''),
  GraphQLClient: class {
    request = request
  },
}))
vi.mock('src/utils/api/cors', () => ({ withCors: () => (h: unknown) => h }))
vi.mock('src/utils/api/rateLimit', () => ({ withRateLimit: () => (h: unknown) => h }))

import handler from '../pages/api/about/snapshot'

const PAGE_SIZE = 1000
const dao = {
  id: '0xdao',
  totalAuctionSales: '0',
  proposalCount: 0,
  ownerCount: 900,
  totalSupply: 1,
}

const getMembers = async () => {
  const res = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() }
  await handler({ method: 'GET' } as NextApiRequest, res as unknown as NextApiResponse)
  const { stats } = res.json.mock.calls[0][0]
  return stats.find((stat: { id: string }) => stat.id === 'members').value
}

describe('about snapshot members', () => {
  beforeEach(() => {
    request.mockReset()
  })

  it('counts someone once across pages and chains', async () => {
    // A full page of 1000 records held by 500 wallets, then a short page with one repeated
    // wallet (in different casing) and one new wallet
    const wallets = [
      ...Array.from({ length: PAGE_SIZE }, (_, i) => `0xa${i % 500}`),
      '0xA0',
      '0xb0',
    ]
    const owners = wallets.map((owner, i) => ({
      id: `id-${String(i).padStart(5, '0')}`,
      owner,
    }))
    request.mockImplementation(async (query: string, vars: { lastId?: string }) =>
      query.includes('AboutSnapshotOwners')
        ? {
            daotokenOwners: owners
              .filter(({ id }) => id > vars.lastId!)
              .slice(0, PAGE_SIZE),
          }
        : { daos: [dao] }
    )

    expect(await getMembers()).toBe('501')
    const ownerCalls = request.mock.calls.filter(([q]) =>
      q.includes('AboutSnapshotOwners')
    )
    expect(ownerCalls).toHaveLength(PUBLIC_DEFAULT_CHAINS.length * 2)
    expect(ownerCalls.at(-1)![1].lastId).toBe('id-00999')
  })

  it('falls back to per-DAO counts when an owner query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    request.mockImplementation(async (query: string) => {
      if (query.includes('AboutSnapshotOwners')) throw new Error('subgraph down')
      return { daos: [{ ...dao, ownerCount: 7 }] }
    })

    expect(await getMembers()).toBe(String(7 * PUBLIC_DEFAULT_CHAINS.length))
  })

  it('uses the field name the subgraph generates for DAOTokenOwner', () => {
    // graph-node lowercases a leading acronym run, so DAOTokenOwner becomes daotokenOwners
    const source = readFileSync(
      resolve(__dirname, '../pages/api/about/snapshot.ts'),
      'utf8'
    )
    expect(source).toContain('daotokenOwners(')
    expect(source).not.toContain('daoTokenOwners')
  })
})
