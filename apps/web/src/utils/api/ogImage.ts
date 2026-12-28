import { getFetchableUrls, getGatewayHeaders } from '@buildeross/ipfs-service/gateway'

const REQUEST_TIMEOUT_MS = 4_000
// Edge functions must start responding within 25s
const TOTAL_TIMEOUT_MS = 12_000
const MAX_BYTES = 10 * 1024 * 1024

/** Formats the share image renderer can draw. It fails the whole image on others. */
const detectType = (bytes: Uint8Array): string | undefined => {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg'
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif'
  const start = new TextDecoder().decode(bytes.subarray(0, 1024)).trimStart()
  if (/^(<\?xml|<!--|<!doctype svg|<svg)/i.test(start) && /<svg/i.test(start)) {
    return 'image/svg+xml'
  }
  return undefined
}

const toBase64 = (bytes: Uint8Array): string => {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/**
 * Loads an image for a share image as a data URI, trying each gateway in turn. The
 * renderer would otherwise fetch it without our gateway key and with no fallback.
 */
export const loadOgImage = async (
  uri: string | null | undefined
): Promise<string | undefined> => {
  const deadline = Date.now() + TOTAL_TIMEOUT_MS

  for (const url of getFetchableUrls(uri) ?? []) {
    if (url.startsWith('data:')) return url
    const remaining = deadline - Date.now()
    if (remaining <= 0) break

    try {
      const res = await fetch(url, {
        headers: getGatewayHeaders(url),
        signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, remaining)),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const bytes = new Uint8Array(await res.arrayBuffer())
      if (bytes.length > MAX_BYTES) return undefined
      const type = detectType(bytes)
      if (!type) return undefined
      return `data:${type};base64,${toBase64(bytes)}`
    } catch (err) {
      console.warn(`OG image: failed to fetch ${url}: ${(err as Error).message}`)
    }
  }

  return undefined
}
