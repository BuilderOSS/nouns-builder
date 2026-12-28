import type { NextApiRequest, NextApiResponse } from 'next'
import { pinJsonToIPFS } from 'src/services/pinataService'
import { type AuthContext, withAuth } from 'src/utils/api/authMiddleware'
import { withBotCheck } from 'src/utils/api/botCheck'
import { withErrorHandling } from 'src/utils/api/error'
import { withRateLimit } from 'src/utils/api/rateLimit'
import { withSameOrigin } from 'src/utils/api/sameOrigin'

const handler = withErrorHandling(
  withRateLimit({
    maxRequests: 15,
    windowSeconds: 60,
    keyPrefix: 'pinata:pin-json',
  })(
    withAuth(
      withSameOrigin(
        withBotCheck(
          async (
            req: NextApiRequest,
            res: NextApiResponse,
            _authContext: AuthContext
          ) => {
            if (req.method !== 'POST') {
              res.setHeader('Allow', ['POST'])
              return res.status(405).end(`Method ${req.method} Not Allowed`)
            }

            const result = await pinJsonToIPFS(req.body)
            return res.status(200).json(result)
          }
        )
      )
    )
  )
)

export default handler
