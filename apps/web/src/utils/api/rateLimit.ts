import { withTimeout } from '@buildeross/utils/withTimeout'
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next'
import { getRedisConnection } from 'src/services/redisConnection'

import { getSession } from './authMiddleware'

const REDIS_TIMEOUT_MS = 1000

/**
 * Counts a request and returns the total for the current window.
 *
 * Rejects if Redis stalls, so that callers fail open instead of hanging.
 */
const countRequest = (
  redis: NonNullable<ReturnType<typeof getRedisConnection>>,
  key: string,
  maxRequests: number,
  windowSeconds: number
) =>
  withTimeout(
    async () => {
      const requests = await redis.incr(key)

      // A counter can lose its expiry if Redis fails between the two commands. Without
      // the second check it would then block this client forever.
      if (requests === 1 || (requests > maxRequests && (await redis.ttl(key)) < 0)) {
        await redis.expire(key, windowSeconds)
      }

      return requests
    },
    REDIS_TIMEOUT_MS,
    'Rate limit check'
  )

interface RateLimitOptions {
  /**
   * Maximum number of requests allowed within the time window
   * @default 30
   */
  maxRequests?: number

  /**
   * Time window in seconds
   * @default 60 (1 minute)
   */
  windowSeconds?: number

  /**
   * Custom key prefix for this specific endpoint
   * @default "api"
   */
  keyPrefix: string
}

interface TieredRateLimitOptions {
  /**
   * Shared key prefix for this endpoint family
   */
  keyPrefix: string

  /**
   * Anonymous request budget
   */
  anonymousMaxRequests?: number

  /**
   * Anonymous time window in seconds
   */
  anonymousWindowSeconds?: number

  /**
   * Authenticated request budget
   */
  authenticatedMaxRequests?: number

  /**
   * Authenticated time window in seconds
   */
  authenticatedWindowSeconds?: number
}

const getClientIp = (req: NextApiRequest) => {
  const xff = req.headers['x-forwarded-for'] ?? req.headers['x-real-ip']
  const rawIp = Array.isArray(xff)
    ? xff[0]
    : typeof xff === 'string'
      ? xff.split(',')[0]?.trim()
      : (req.socket.remoteAddress ?? 'unknown')

  return rawIp || 'unknown'
}

/**
 * Creates a rate limiting wrapper for API endpoints
 * Uses Redis to track request counts per IP address
 */
export const withRateLimit = ({
  maxRequests = 30,
  windowSeconds = 60, // 1 minute
  keyPrefix,
}: RateLimitOptions) => {
  return <T extends NextApiHandler>(handler: T): T => {
    return (async (req: NextApiRequest, res: NextApiResponse) => {
      try {
        const redisConnection = getRedisConnection()

        // Skip rate limiting if Redis is not available
        if (!redisConnection) {
          console.warn('Rate limiting skipped: Redis connection not available')
          return handler(req, res)
        }

        // Derive client IP safely
        const xff = req.headers['x-forwarded-for'] ?? req.headers['x-real-ip']
        const rawIp = Array.isArray(xff)
          ? xff[0]
          : typeof xff === 'string'
            ? xff.split(',')[0]?.trim()
            : (req.socket.remoteAddress ?? 'unknown')
        const clientIp = rawIp || 'unknown'

        // Create rate limit key scoped by route (path only) + IP
        const route = req.url?.split('?')[0] ?? ''
        const rateLimitKey = `${keyPrefix}:ratelimit:${route}:${clientIp}`

        // Increment request count
        const requests = await countRequest(
          redisConnection,
          rateLimitKey,
          maxRequests,
          windowSeconds
        )

        // Check if rate limit exceeded
        if (requests > maxRequests) {
          res.setHeader('Retry-After', windowSeconds.toString())
          res.status(429).json({
            error: 'Rate limit exceeded',
            retryAfter: windowSeconds,
            limit: maxRequests,
            windowSeconds,
          })
          return
        }

        // Add rate limit headers
        res.setHeader('X-RateLimit-Limit', maxRequests.toString())
        res.setHeader(
          'X-RateLimit-Remaining',
          Math.max(0, maxRequests - requests).toString()
        )
        const resetAt = Math.floor(Date.now() / 1000) + windowSeconds
        res.setHeader('X-RateLimit-Reset', resetAt.toString())

        // Continue to actual handler
        return handler(req, res)
      } catch (error) {
        console.error('Rate limiting error:', error)
        // On rate limiting errors, continue without blocking (fail open)
        return handler(req, res)
      }
    }) as T
  }
}

export const withTieredRateLimit = ({
  keyPrefix,
  anonymousMaxRequests = 5,
  anonymousWindowSeconds = 60,
  authenticatedMaxRequests = 60,
  authenticatedWindowSeconds = 60,
}: TieredRateLimitOptions) => {
  return <T extends NextApiHandler>(handler: T): T => {
    return (async (req: NextApiRequest, res: NextApiResponse) => {
      try {
        const redisConnection = getRedisConnection()

        // Skip rate limiting if Redis is not available
        if (!redisConnection) {
          console.warn('Rate limiting skipped: Redis connection not available')
          return handler(req, res)
        }

        const route = req.url?.split('?')[0] ?? ''
        const clientIp = getClientIp(req)
        const session = await getSession(req, res)
        const isAuthenticated = !!session?.siwe?.address
        const tier = isAuthenticated ? 'auth' : 'anon'
        const identity = isAuthenticated ? session!.siwe!.address.toLowerCase() : clientIp
        const maxRequests = isAuthenticated
          ? authenticatedMaxRequests
          : anonymousMaxRequests
        const windowSeconds = isAuthenticated
          ? authenticatedWindowSeconds
          : anonymousWindowSeconds

        const rateLimitKey = `${keyPrefix}:ratelimit:${route}:${tier}:${identity}`
        const requests = await countRequest(
          redisConnection,
          rateLimitKey,
          maxRequests,
          windowSeconds
        )

        if (requests > maxRequests) {
          res.setHeader('Retry-After', windowSeconds.toString())
          res.status(429).json({
            error: 'Rate limit exceeded',
            retryAfter: windowSeconds,
            limit: maxRequests,
            windowSeconds,
            tier,
          })
          return
        }

        res.setHeader('X-RateLimit-Limit', maxRequests.toString())
        res.setHeader(
          'X-RateLimit-Remaining',
          Math.max(0, maxRequests - requests).toString()
        )
        res.setHeader('X-RateLimit-Tier', tier)
        const resetAt = Math.floor(Date.now() / 1000) + windowSeconds
        res.setHeader('X-RateLimit-Reset', resetAt.toString())

        return handler(req, res)
      } catch (error) {
        console.error('Rate limiting error:', error)
        return handler(req, res)
      }
    }) as T
  }
}
