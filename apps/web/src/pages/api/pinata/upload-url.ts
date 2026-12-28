import type { NextApiRequest, NextApiResponse } from 'next'
import { createSignedUploadUrl } from 'src/services/pinataService'
import { type AuthContext, withAuth } from 'src/utils/api/authMiddleware'
import { withBotCheck } from 'src/utils/api/botCheck'
import { withErrorHandling } from 'src/utils/api/error'
import { withRateLimit } from 'src/utils/api/rateLimit'
import { withSameOrigin } from 'src/utils/api/sameOrigin'

const handler = withErrorHandling(
  withRateLimit({
    maxRequests: 20,
    windowSeconds: 60,
    keyPrefix: 'pinata:upload-url',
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

            const { type } = req.body
            const result = await createSignedUploadUrl(type)
            return res.status(200).json(result)
          }
        )
      )
    )
  )
)

export default handler
