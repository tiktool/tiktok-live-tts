# TikTok LIVE text to speech page for OBS

A ready-made page that reads your TikTok LIVE chat aloud. Open it in a browser tab or add it to OBS as a browser source. Plain HTML, CSS and JavaScript: no install, no build, no dependencies.

Page: https://tiktool.github.io/tiktok-live-tts/

Made by TikTools. Not affiliated with TikTok.

## What you need

- A tik.tools key. A [7-day evaluation key is free](https://tik.tools/login), paid plans apply after that (see [pricing](https://tik.tools/pricing)). The page receives chat through the tik.tools WebSocket API.
- A browser with speech support (Chrome, Edge, Safari) or OBS.

## Use it in OBS

1. Open the page, type your TikTok username and your key, and press **Copy OBS link**.
2. In OBS add a **Browser** source and paste the link as the URL.
3. In the source properties turn on **Control audio via OBS**, so the voice appears in the audio mixer. Tick "Empty transparent overlay" before copying if you want a sound-only source.

The OBS link holds your settings after the `#`. Browsers never send that part to a server, so nothing goes to GitHub. The link contains your key: do not show it on stream and do not share it.

A browser tab needs one click before it may speak. OBS does not.

## Options

| Option | What it does | Link name |
| --- | --- | --- |
| Username | TikTok user to read chat from | `u` |
| Key | Your tik.tools key | `k` |
| Voice | Voice name from your browser or system | `v` |
| Speed | 0.5 to 2 | `r` |
| Read the name | `1` reads the name before each comment, `0` does not | `n` |
| Blocked words | Comma separated, matching comments are skipped | `b` |
| Longest message | 20 to 500 characters, longer comments are cut | `m` |
| Hide | `1` shows an empty transparent page, sound only | `hide` |

Example: `https://tiktool.github.io/tiktok-live-tts/#u=yourname&k=YOUR_KEY&n=1&hide=1`

Links in comments are spoken as "link". At most 20 comments wait to be spoken, the oldest are dropped first. The list on the page shows the latest 30.

## Connection messages

Close codes seen from the live socket, and what the page shows:

| Code | Meaning | Page says | Retries |
| --- | --- | --- | --- |
| 4401 | Key not accepted | That key was not accepted. Check the key and try again. | no |
| 4404 | User is not live | That user is not live right now. | yes |
| 4005 | The live ended or restarted | The live ended or restarted. | yes |
| other | Network drop or anything else | Connection lost. | yes |

Retries wait 2, 4, 8, 16, 30 and 30 seconds. After 6 tries the page stops and shows a Try again button.

## Check

```
node test.mjs
```

Covers the parts that do not need a browser: link parsing and building, blocked words, length cap, queue cap, close code mapping, message parsing. The pure code is in `docs/tts.js`.

## Licence

MIT, see LICENSE.
