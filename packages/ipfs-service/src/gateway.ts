import { BASE_URL } from '@buildeross/constants/baseUrl'

import { isNormalizeableIPFSUrl, normalizeIPFSUrl } from './url'

export const PINATA_GATEWAY =
  process.env.NEXT_PUBLIC_PINATA_GATEWAY || 'nouns-builder.mypinata.cloud'

export const IPFS_GATEWAYS = [
  `https://${PINATA_GATEWAY}`,
  'https://ipfs.io',
  'https://magic.decentralized-content.com',
  'https://dweb.link',
  'https://gateway.pinata.cloud',
  'https://w3s.link',
  'https://ipfs.decentralized-content.com',
]

export function isPinataGatewayUrl(url: string | null | undefined): boolean {
  return !!url && url.startsWith(`https://${PINATA_GATEWAY}/`)
}

/**
 * Headers a server needs to fetch a gateway URL. Our Pinata gateway only accepts allowed
 * site origins or a gateway key, and servers don't send an origin. The key must stay
 * server-side: it is undefined in browser bundles and is never sent to other hosts.
 */
export function getGatewayHeaders(url: string): Record<string, string> {
  const key = process.env.PINATA_GATEWAY_KEY
  return key && isPinataGatewayUrl(url) ? { 'x-pinata-gateway-token': key } : {}
}

export function ipfsGatewayUrls(url: string | null | undefined): string[] | undefined {
  if (!url || typeof url !== 'string') return undefined
  const normalizedIPFSUrl = normalizeIPFSUrl(url)
  if (normalizedIPFSUrl) {
    return IPFS_GATEWAYS.map((gateway) =>
      normalizedIPFSUrl.replace('ipfs://', `${gateway}/ipfs/`)
    )
  }
  return undefined
}

export function getFetchableUrls(uri: string | null | undefined): string[] | undefined {
  if (!uri || typeof uri !== 'string') return undefined
  // If it can be turned into an IPFS URL
  if (isNormalizeableIPFSUrl(uri)) {
    // Return the gateway URL
    return ipfsGatewayUrls(uri)
  }

  // If it is already a blob or data-uri
  if (/^(data:|blob:)/.test(uri)) {
    // Return the URI
    return [uri]
  }

  // If it is a http(s) URL
  if (/^https?:\/\//.test(uri)) {
    let replaced = uri.replace(
      'api.zora.co/renderer/stack-images',
      'nouns.build/api/renderer/stack-images'
    )
    replaced = replaced.replace(
      'https://nouns.build/api/renderer/stack-images',
      BASE_URL + '/api/renderer/stack-images'
    )
    return [replaced]
  }
  return undefined
}
