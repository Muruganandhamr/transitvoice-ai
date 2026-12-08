# Design decisions: prototype to v1.0

A log of what changed and why, for the case study. The "problem" column states design assumptions from reviewing the prototype, not findings from user testing. Test them with riders before calling them insights.

## Positioning

**Decision:** TransitVoice is a voice layer that works with Chennai One. It is not a rival app.
**Why:** Chennai One (CUMTA, 2025) already does tickets, journey planning and live tracking. Competing on data or ticketing makes no sense. The gap is access: typing, scrolling and reading. The "Buy ticket in Chennai One" handoff makes the partnership visible in the product.

## Voice UX

| Change | Problem it solves |
|---|---|
| Start and end tones, plus a short vibration | Without a cue, people may start talking before the mic is on. |
| Live captions while speaking | Without them, users can't tell whether they are being heard. |
| Tap the mic to stop, or tap it to interrupt speech | Users shouldn't have to wait out a reply they already understood. |
| "You said ..." line with a **Fix** button | Mishearing is unavoidable. Correcting it now takes one tap instead of saying the whole question again. |
| Question and choice buttons stay on screen while it listens again | Before, the app asked "Adyar Depot or Adyar Signal?" and then hid the options while listening. |
| Clear error states for a blocked mic, no internet and no voice support, each with a next step | "Something went wrong" leaves low-confidence users stuck. |
| "Type" always in the dock | It's the fallback for loud places and the safety net for the live demo. |

## Fewer questions

| Change | Why |
|---|---|
| Current stop from GPS (asked only when the user taps "Use my location"), or picked once from a list | "Which stop are you at?" was the extra turn in almost every prototype flow. Asking for location on first load, before people know why, gets denied. |
| Recent trips on the home screen | Daily commuters repeat the same few trips. |
| Example questions you can tap | Fixes the empty-mic problem ("what am I allowed to say?") and teaches the phrasing. |

## The answer screen

- **Route board:** amber LED-style route number on a dark panel, based on the boards on the front of Chennai buses. Riders already scan for that shape, so the board is the one bold element on the screen.
- **Minutes count down live**, so the answer stays right while you wait.
- **Mode colours and icons** (bus amber, train maroon, metro blue) let people who read less tell modes apart at a glance.
- **Approximate fare and "Timetable estimate, not live"** on every answer. Honest about the data, which is what trust depends on.
- **"Other ways"** shows up to two alternatives below the main answer, because the soonest bus isn't always the one people want.

## Accessibility

- Atkinson Hyperlegible (designed for low-vision readers) for all text. Barlow Condensed only for route numbers.
- Text size setting (Large and Extra large) scales the whole interface.
- Slow speaking speed setting.
- Tamil captions on every answer, and spoken Tamil when the device has a Tamil voice.
- Touch targets of at least 48 px, mic of at least 104 px placed in the thumb zone. Visible focus, reduced-motion support, screen-reader labels.

## For the demo and pilots

- **"How it understood you" panel** (press P): heard, understood, decided. It turns the AI from a black box into something judges, and later transit partners, can inspect.

## Scope cuts, on purpose

- No account or login: nothing to set up for first-time users.
- No live data claims: the schedule model is labelled as such.
- Speech recognition stays en-IN. It copes with romanised Tamil mixed into English better than ta-IN does for this parser. A Tamil-script parser is a later step.
- No service worker. Speech-to-text needs internet anyway, and caching bugs are a risk the week before a live demo.

## Known risks

- Browser speech recognition needs internet and sends audio to the browser vendor. A production version needs an on-device or contracted Indic speech provider.
- The Tamil copy should be checked by native speakers with the target users (seniors, domestic workers) before a pilot.
- Route numbers, times, platforms and fares are mock data.
