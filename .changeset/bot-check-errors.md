---
'@buildeross/create-proposal-ui': patch
'@buildeross/hooks': patch
'@buildeross/ipfs-service': patch
'@buildeross/utils': patch
---

Show what to do when an API rejects a request with `BOT_CHECK_FAILED`. Uploads now show the server's error, failed CID pins are logged, and proposal simulation uses `fetch` instead of axios.
