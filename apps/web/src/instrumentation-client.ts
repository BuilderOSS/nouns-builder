import { initBotId } from 'botid/client/core'
import { BOT_PROTECTED_ROUTES } from 'src/constants/botProtectedRoutes'

// Does nothing under `next dev`.
initBotId({ protect: BOT_PROTECTED_ROUTES })
