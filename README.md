# TikTok LIVE text to speech page

A ready-made page that reads your TikTok LIVE chat aloud with your browser's own voices. Open it in Chrome or Edge on the computer you stream from. Plain HTML, CSS and JavaScript: no install, no build, no dependencies.

Page: https://tiktool.github.io/tiktok-live-tts/

Made by TikTools. Not affiliated with TikTok.

## What you need

- A tik.tools key. A [7-day evaluation key is free](https://tik.tools/login), paid plans apply after that (see [pricing](https://tik.tools/pricing)). The page receives chat through the tik.tools WebSocket API.
- Chrome or Edge on the computer you stream from.

## Steps

1. Open the page in Chrome or Edge on the computer you stream from.
2. Type your TikTok username and your tik.tools key, then press **Start** while you are live. The click is needed: browsers block speech until you click.
3. Keep the tab open. In OBS the sound is picked up by **Desktop Audio** (OBS captures desktop audio by default), or add an **Application Audio Capture (BETA)** source for Chrome or Edge (Windows 10 version 2004 or later, OBS 28 or later, see the [OBS guide](https://obsproject.com/kb/application-audio-capture-guide)).

Voice inside an OBS Browser source is not supported here: reports say the voice list comes back empty there. If the page finds no voices it says so.

**Copy start link** builds a link with your settings after the `#`. Browsers never send that part to a server, so nothing goes to GitHub. The link contains your key: do not show it on stream and do not share it. Opening it still needs one click on the page before the voice may speak.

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

Example: `https://tiktool.github.io/tiktok-live-tts/#u=yourname&k=YOUR_KEY&n=1`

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
