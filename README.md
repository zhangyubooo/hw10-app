# Unspoken

A tarot drawing app for iPhone, built with React Native and Expo for 15-113 HW10.

## What it does and why

Unspoken lets you draw tarot cards the way you would with a real deck: you hold a question in your mind, turn a ring of 78 face-down cards with your thumb, pull out as many as you want, and flip them together. There is no text box and no interpretation, only the cards.

I chose this because my friends and I draw tarot cards for fun all the time, but none of us carries a physical deck around. I wanted something on my phone that keeps the feeling of handling real cards.

## Screens

**Title screen.** A black screen with the title. Tap anywhere to enter.

**Draw screen (`/`).**

- A ring of 78 face-down cards is centered on the bottom-right corner of the screen, so a quarter of it is visible. Drag to rotate it; flick and it keeps spinning.
- Tap a card and it flies to the tray at the top, numbered in the order you picked it. Tap a card in the tray and it flies back to its own slot. You can pull 1 to 12 cards.
- Tap REVEAL. The ring leaves, the cards arrange into a spread sized to how many you pulled, and they flip face-up one by one. Reversed cards appear upside-down.
- Tap NEW DRAW to reshuffle and start another round.

**History (`/history`).** Every revealed reading is saved automatically. This screen lists them newest first, with the date, the number of cards and small thumbnails.

**Reading (`/reading/[id]`).** Opens one saved reading as the same spread, in the same order and orientation. A reading can be deleted here, after a confirmation.

All 78 card faces and the card back are drawn in code with SVG. There are no image files for cards. Each face is reduced to one geometric symbol, an index, and the card's name.

## How to run it

Requirements: Node.js 22.13 or newer, a free Expo account, and the Expo Go app.

```bash
git clone https://github.com/zhangyubooo/hw10-app.git
cd hw10-app
npm install
npx expo login      # same account as Expo Go on the phone
npx expo start
```

Scan the QR code with the iPhone Camera app. The phone and the computer must be on the same Wi-Fi network; if the connection fails, use `npx expo start --tunnel`.

- **Expo SDK:** 58 (`expo ~58.0.26`, created with `npx create-expo-app@latest`, template `default@sdk-58`)
- **Device path:** a physical iPhone 16 Pro Max running iOS 27.2.1, through Expo Go.
- **Developed on:** macOS, Node 26.13.1
- The app is fully local. It needs no backend, no API keys and no network connection once loaded.

## Spec, build and review

The app was built with the process the assignment describes, and the commit history shows each stage:

1. `spec` — `SPEC.md`, written before any app code.
2. `Raw agentic build output` — one agent (Claude Code) built the whole app from the spec, unedited.
3. `Add AI review` — a second, fresh Claude Code session reviewed the code against the spec and wrote `REVIEW.md`, kept exactly as it was produced.
4. `Fixes after AI review` — fixes for the review's findings and for problems I found on the phone.
5. `Polish and final adjustments`.

### What the review found, and what it missed

The review marked all 30 acceptance criteria as PASS and still found a real bug that the criteria did not cover (finding 31: a card returned from the tray slid sideways across the tray before flying home). It also correctly explained two problems I had already seen on the phone: the visible seam where the ring closes (finding 32) and the pixelated cards (findings 41–43).

It did not catch three things I found by using the app: the revealed cards vanished instantly on NEW DRAW, the order numbers were too small when only a few cards were drawn, and the second HISTORY button was redundant. The review was a static reading of the code and said so. My takeaway is that the acceptance criteria I wrote were specific enough to check behaviour, but none of them described visual quality, so neither the build agent nor the reviewer was held to it.

### Review findings I fixed

- Finding 31 [FAIL]: returning card slides sideways.
- Finding 32: ring seam. The stacking discontinuity is now kept in the off-screen part of the ring.
- Findings 41–43: blurry and pixelated cards.
- Finding 33: guard against saving a reading twice.
- Finding 44: history thumbnails simplified.

### Review findings I chose not to fix

- **Finding 34** (rewriting storage drops entries that failed validation): this matches the spec's "treated as empty" rule and is acceptable for a local app with no irreplaceable data.
- **Finding 36** (VoiceOver cannot pick ring cards): a real gap, but making a gesture-driven ring accessible is beyond the scope of this assignment.
- **Finding 37** (unused template dependencies in `package.json`): left in place on purpose. Removing packages risks breaking the SDK-matched dependency set that `create-expo-app` generated.
- **Finding 38** (small style duplications): no effect on behaviour.
- **Finding 40** (all 78 ring cards stay mounted): the build agent did this deliberately to avoid blank gaps on a fast flick, and the ring is smooth on my phone.
- **Finding 45** (card names are small in a 12-card spread): a limit of the screen size. The names stay sharp because they are vector text.

### Where the final app differs from SPEC.md on purpose

`SPEC.md` is unchanged from the version committed before the build. After testing on the phone I changed three things:

- The spec puts NEW DRAW and HISTORY at the bottom after a reveal. I removed that HISTORY button because the top-left History button is already on screen.
- The spec describes REVEAL as a circular gold button. It is now gold text only.
- The spec opens directly on the ring. There is now a title screen first, and the ring animates in from the corner.

## One thing that surprised me

I expected the card faces to be the part that needed the most back-and-forth. All 78 are drawn in code from written descriptions in the spec, with no image files, and I assumed I would have to polish them several times before I liked them. Instead I was happy with the designs the first time the agent drew them. The things that did need fixing were ones I had not thought to write down, like how sharp the cards render and how the ring's stacking order closes.

## Demo video

https://drive.google.com/drive/folders/1-7L_vUfeA-glpo-V3WcM-YlmzlyqPWGn?usp=sharing
