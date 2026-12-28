// @vitest-environment node
import { loadOgImage } from 'src/utils/api/ogImage'
import { getImageData } from 'src/utils/renderer/fetchLayer'
import { makePng, RED, solid } from 'src/utils/renderer/testImages'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const URI = 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/a.png'
const PINATA = 'https://nouns-builder.mypinata.cloud/'
const KEY_HEADER = 'x-pinata-gateway-token'

const fetchMock = vi.fn<typeof fetch>()
const keysSent = () =>
  fetchMock.mock.calls.map(([url, init]) => [
    String(url).startsWith(PINATA),
    new Headers(init?.headers).get(KEY_HEADER),
  ])

describe('server requests to IPFS gateways', () => {
  let png: Buffer

  beforeEach(async () => {
    png = await makePng(4, solid(RED))
    vi.stubEnv('PINATA_GATEWAY_KEY', 'test-key')
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    fetchMock.mockReset()
    // Like production: Pinata wants the key
    fetchMock.mockImplementation(async (_url, init) =>
      new Headers(init?.headers).get(KEY_HEADER) === 'test-key'
        ? new Response(new Uint8Array(png))
        : new Response('', { status: 401 })
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('loads artwork layers from Pinata with the key', async () => {
    expect(await getImageData(URI)).toEqual(png)
    expect(keysSent()).toEqual([[true, 'test-key']])
  })

  it('loads share images from Pinata with the key', async () => {
    expect(await loadOgImage(URI)).toBe(`data:image/png;base64,${png.toString('base64')}`)
    expect(keysSent()).toEqual([[true, 'test-key']])
  })

  it('falls back to other gateways without sending them the key', async () => {
    fetchMock.mockImplementation(async (url) =>
      String(url).startsWith('https://dweb.link/')
        ? new Response(new Uint8Array(png))
        : new Response('', { status: 429 })
    )
    expect(await loadOgImage(URI)).toMatch(/^data:image\/png/)
    expect(keysSent().slice(1)).toEqual(
      keysSent()
        .slice(1)
        .map(() => [false, null])
    )
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1)
  })

  it('skips an image the renderer cannot draw instead of failing', async () => {
    fetchMock.mockImplementation(async () => new Response('RIFF0000WEBPVP8 '))
    expect(await loadOgImage(URI)).toBeUndefined()
  })

  it('returns nothing when every gateway fails or there is no image', async () => {
    fetchMock.mockImplementation(async () => new Response('', { status: 500 }))
    expect(await loadOgImage(URI)).toBeUndefined()
    expect(await loadOgImage(undefined)).toBeUndefined()
  })
})
