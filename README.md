# Train and Bus Helper

A voice-first assistant for people in Chennai who struggle with transport apps.
Say **"When is the next bus to T. Nagar?"** and hear **"Bus 21G arrives in 6 minutes."**
No menus, no typing, no timetable to read.

Built for the Scaler x Wispr **India Runs on Voice** hackathon, Round 2.
Theme: **Everyday access for all.**

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Chrome or Edge** and tap the big microphone.
No API keys and no `.env` file are needed. Microphone access works on `localhost` and on HTTPS.

Without Docker:

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # 12 tests for parsing, timetable and conversation flow
```

## Try these

| Say | What happens |
|---|---|
| "When is the next bus to T. Nagar?" | Asks "Which stop are you at?" |
| "Adyar Depot" | "Bus 21G to T. Nagar arrives in N minutes. The next one is in N+15 minutes." |
| "Remind me when it's two stops away" | Spoken + on-screen alert |
| "Which platform for the train to Tambaram?" | Nearest station and platform |
| "How do I go to Tambaram?" | Spoken multi-leg plan |
| "Guindy poga entha bus?" | Tamil-English mix works |
| "No, I said Guindy" | Throws away the last answer and re-runs |
| "Adyar" | "Do you mean Adyar Depot or Adyar Signal?" |

Demo helpers (URL parameters): `?time=08:30` pretends it is 8:30 am (timetable is mock data
and buses do not run at night); `?demo=1` shortens reminder waits so they fire in seconds.

## How it works

Each part can be tested alone (`src/lib/`):

| File | Job |
|---|---|
| `speech.js` | Browser Web Speech API: listen (en-IN), speak, 5-second silence timer |
| `parser.js` | Intent detection, fuzzy stop matching, Tamil words (eppo, enga, entha, poga, illa...) |
| `timetable.js` | Next arrival, direct and one-change plans, platforms, nearest alternative |
| `reply.js` | Builds short spoken replies (max two sentences) and the big on-screen card |
| `dialog.js` | Pure conversation engine: slots, confirmation, disambiguation, corrections, fallbacks |
| `data/transit.json` | Mock data: 9 stops, 6 bus routes, 3 train routes |

## Safety design

- Confidence below 0.6: the app repeats what it thinks it heard and asks yes or no. It never guesses.
- Every answer says "Based on the schedule, not live tracking".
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
"# train-and-bus-helper" 
"# train-and-bus-helper" 
"# train-and-bus-helper" 
