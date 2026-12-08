# TransitVoice AI

The voice layer for Chennai's buses, trains and metro.
Say **"When is the next bus to T. Nagar?"** and hear **"Bus 21G arrives in 6 minutes."**
No menus, no typing, no timetable to read. Tickets hand off to the city's **Chennai One** app.

Built for the Scaler x Wispr **India Runs on Voice** hackathon. Theme: **Everyday access for all.**

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Chrome or Edge** and tap the microphone.
No API keys and no `.env` file are needed. Microphone and location work on `localhost` and on HTTPS.

Without Docker:

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 18 tests: parsing, timetable, conversation flow
```

Demo link with a fixed morning time, a set stop, fast reminders and the AI panel:
`http://localhost:3000/?time=08:30&near=adyar-depot&demo=1&present=1`

## What's new in v1.0

- Current stop from GPS or a one-time pick, so it rarely has to ask "Which stop are you at?"
- Live captions while you speak, start and end tones, and tap to interrupt
- "You said ..." with one-tap **Fix**, plus **Type** for loud places
- Route-board answer with a live countdown, fare estimate and other options
- Chennai Metro (Blue and Green lines), and "next metro to ..." picks the metro
- "Alert me" reminder with sound and vibration
- Tamil captions on every answer, and spoken Tamil when the device has a Tamil voice
- Settings for text size and speaking speed; Atkinson Hyperlegible type
- "How it understood you" panel (press **P**) showing heard, understood and decided
- "Buy ticket in Chennai One" handoff

See `docs/DESIGN_DECISIONS.md` for the reasoning and `docs/FINALE_DEMO.md` for the live demo script.

## Try these

| Say | What happens |
|---|---|
| "When is the next bus to T. Nagar?" | Answers straight away if your stop is set, otherwise asks "Which stop are you at?" |
| "Adyar Depot" | "Bus 21G to T. Nagar arrives in N minutes. The next one is in N+15 minutes." |
| "Remind me when it's two stops away" | Spoken + on-screen alert |
| "Which platform for the train to Tambaram?" | Nearest station and platform |
| "How do I go to Tambaram?" | Spoken multi-leg plan |
| "Guindy poga entha bus?" / "T. Nagar bus eppo varum?" | Tamil-English mix works |
| "Next metro to Airport" | Prefers the metro |
| "What can I ask?" | Shows example questions |
| "No, I said Guindy" | Throws away the last answer and re-runs |
| "Adyar" | "Do you mean Adyar Depot or Adyar Signal?" |

Demo helpers (URL parameters): `?time=08:30` pretends it is 8:30 am (timetable is mock data
and buses do not run at night); `?near=adyar-depot` sets your stop; `?demo=1` shortens reminder
waits so they fire in seconds; `?present=1` opens the "How it understood you" panel.

## How it works

Each part can be tested alone (`src/lib/`):

| File | Job |
|---|---|
| `speech.js` | Browser Web Speech API: listen (en-IN) with live captions, speak (en-IN or ta-IN), earcons, silence timer |
| `parser.js` | Intent detection, fuzzy stop matching, Tamil words (eppo, enga, entha, poga, illa...) |
| `timetable.js` | Next arrival, direct and one-change plans, platforms, nearest alternative |
| `reply.js` | Builds short spoken replies (max two sentences) and the big on-screen card |
| `dialog.js` | Pure conversation engine: slots, confirmation, disambiguation, corrections, fallbacks |
| `store.js` | Saves settings and recent trips on the device |
| `components/` | Route board, settings and stop sheets, the "How it understood you" panel |
| `data/transit.json` | Mock data: 11 stops, 6 bus routes, 3 train routes, 2 metro lines, Tamil names, fares |

## Safety design

- Confidence below 0.6: the app repeats what it thinks it heard and asks yes or no. It never guesses.
- Every answer says "Timetable estimate, not live".
- Silence twice: large tap buttons for popular stops.
- Browser without speech support: clear message plus tap buttons.
- No bus found: says so honestly and offers the nearest alternative.

## Limits (honest)

- Timetable is **mock data**; there is no live transit feed.
- Speech recognition uses the browser's built-in engine. It works best in Chrome/Edge and its
  accuracy on Tamil-English mixes varies. `speech.js` is the only file to change to use another provider.
- English (en-IN) speech with common Tamil words; not full Tamil.

## Configuration

`.env.example` lists one optional placeholder. The app starts without any `.env`.
