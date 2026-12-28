# Bot protection

nouns.build runs directly on Vercel, so bot protection uses Vercel's free tools. Don't put Cloudflare's proxy in front of it: [Vercel's Bot Protection stops working behind a reverse proxy](https://vercel.com/docs/bot-management).

## In the code

- **BotID** runs on the costly POST routes. To protect another route, add it to `BOT_PROTECTED_ROUTES` in `apps/web/src/constants/botProtectedRoutes.ts` **and** wrap its handler in `withBotCheck`. Doing only one of these fails a test. Listing is required because an unlisted route rejects real users.
- Call protected routes with `fetch`, not axios. `initBotProtection` can only recover from a blocked BotID script for `fetch`.
- **Sign-in is not protected by BotID**, so a blocked or broken BotID script can't lock anyone out. It still has a rate limit, an origin check and signature verification.
- If the check fails on the server or takes longer than 3 seconds, the request is allowed and an error is logged.
- If BotID's script doesn't load in the browser within 10 seconds, the request isn't sent and the user is asked to reload the page and pause their ad blocker.
- `BOTID_ENFORCE=false` logs detections without blocking. Redeploy after changing it. It only affects the server: a browser that can't load BotID's script still can't use the protected routes.
- `next dev` never blocks anything.

## In the Vercel dashboard

Do this for each Vercel project (production and testnet).

1. **Settings > Security:** make sure Secure Backend Access with OIDC Federation is on. Without it BotID can't run and lets everything through.
2. **Firewall > Rules:** add a custom rule named `Allow public assets` with the action **Bypass**, matching any of these request paths (joined with **OR**):
   - starts with `/api/renderer/` (NFT artwork; this URL is stored onchain)
   - starts with `/api/og/` (social preview images)
   - starts with `/.well-known/` (Farcaster and WalletConnect)
   - equals `/social-preview.jpg` (default social image)
   - equals `/noggles-square.png` or `/builder-avatar-circle.png` (Farcaster and WalletConnect icons)
3. Add a second custom rule named `Allow link previews`, also **Bypass**. Vercel's verified bot list doesn't include these services, so their link previews would break. Match a **User Agent** containing `Discordbot`, `TelegramBot`, `Slackbot` or `WhatsApp`, each combined (**AND**) with a request path that does not start with `/api/`. User agents can be faked, which is why this rule leaves the API out.
4. **Firewall > Rules > Bot Management:** set **Bot Protection** to **Log**, and **AI Bots** to **Log**. Publish.
5. After a few days, check **Firewall > Traffic** for matches on services we rely on, Farcaster in particular. Add those to the bypass rules.
6. Change **Bot Protection** to **Challenge** and **AI Bots** to **Deny**. Publish.

Bot Protection lets verified bots through, including Google, X and Facebook.

## During an attack

**Attack Mode** in the Firewall is free and challenges every visitor except verified bots. It runs before custom rules, so **the bypass rules above don't apply**. NFT artwork, social images and Farcaster files can stop loading for marketplaces and apps that aren't verified bots.

If the attack has a clear pattern, such as a path, country or user agent, add a custom rule that challenges only that traffic. Place it below the bypass rules. Otherwise use Attack Mode, and turn it off as soon as the attack ends.
