# App Specification — Unspoken

- Expo SDK 58, Expo Router, runs in Expo Go on a physical iPhone

## Overview

Unspoken is a tarot drawing app for iPhone. You hold a question in your mind, turn a ring of 78 face-down cards, pull as many as you want, and flip them together. Nothing is typed and nothing is explained: like a real deck, the app only shows you the cards.

It is for anyone who wants the physical ritual of drawing cards on their phone, whether or not they know tarot. The app is fully local and makes no network requests.

**Goals**

1. Make drawing feel physical: a ring you turn with your thumb, cards that fly out and back, a group flip.
2. A complete 78-card deck drawn entirely in code as minimal geometric faces. No image files for cards.
3. Every revealed reading is saved on the device and can be reopened later.

## Core Features

- A ring of 78 face-down cards centered on the bottom-right corner of the screen, rotated by dragging, with inertia.
- Tap a card to pull it into a tray at the top; tap it again to send it back to its slot. 1 to 12 cards per round.
- One REVEAL button: the ring leaves, the pulled cards arrange into a spread and flip face-up in order, each numbered.
- Upright and reversed cards (reversed = the whole card rotated 180°).
- A complete 78-card deck drawn in code as minimal geometric faces: off-white cards, ink lines, one gold element each, name at the bottom.
- Every revealed reading is saved on the device; a History screen lists them and reopens any one as its original spread.

## User Roles

| Role | Description | Permissions |
|------|-------------|-------------|
| User | The single person using the phone. There are no accounts and no sign-in. | Draw cards, view saved readings, delete saved readings |

## Screens & Navigation

Navigation is a single Stack defined in `src/app/_layout.tsx`. The starter template's tab bar, Explore screen, and demo content are removed.

| Route | File | Purpose |
|---|---|---|
| `/` | `src/app/index.tsx` | Draw screen (select phase, then reveal phase) |
| `/history` | `src/app/history.tsx` | List of saved readings |
| `/reading/[id]` | `src/app/reading/[id].tsx` | One saved reading, shown as its spread |

- The Draw screen has no native header. It shows a text button "History" in the top-left safe area.
- History and Reading screens use the Stack's native header with a back button, styled dark (black background, off-white title).

### Draw screen — select phase

#### Shuffle

A **round** is one complete reading: from an untouched ring, through picking 1–12 cards, to the reveal. The deck is shuffled exactly once per round, when the round begins (on app launch, and when `NEW DRAW` is tapped after a reveal). Shuffling places the 78 cards in a random order around the ring and independently assigns each card upright or reversed with 50% probability.

Within a round nothing is ever reshuffled: picking a card, returning a card to the ring, and rotating the ring do not change any card's position in the ring or its orientation. A card returned to the ring is the same card, in the same slot, with the same orientation as before.

#### The ring

- All 78 cards are face-down, evenly spaced around a full circle whose center is the **bottom-right corner of the screen**. Only about a quarter of the circle is visible: an arc running from the right edge of the screen to the bottom edge.
- The ring's outer radius is about 90% of the screen width. Each card's long axis points along the radius (top of the card facing outward), so the cards fan around the corner and overlap their neighbors.
- Dragging anywhere on the ring rotates it around the corner, following the finger's angular movement. Releasing with velocity lets the ring keep spinning and decelerate to a stop. The ring has no end: it can be rotated indefinitely in either direction.
- For performance, cards far outside the visible arc do not need to be rendered.

#### The tray

The area above the ring is the tray. Selected cards sit here face-down, in the order they were picked.

- Cards are laid out in one straight horizontal row, centered, upright (not rotated), all the same size.
- While they fit, cards sit side by side with a small gap. When the row would be wider than the screen (minus side margins), the cards overlap evenly instead, each later card on top of the previous one, so the row always fits on screen.
- Above each tray card is its order number (1, 2, 3 …) in gold.
- Below the tray, a counter in muted text shows `N / 12`.

#### Picking and returning

- **Tapping a card in the ring** (a tap, not a drag) animates it flying from the ring to the next tray position. Its slot in the ring stays empty. Light haptic.
- **Tapping a card in the tray** animates it flying back to its original empty slot in the ring (wherever that slot currently is, given the ring's rotation). The remaining tray cards close the gap and renumber. Light haptic.
- At most 12 cards can be selected. Tapping a ring card when 12 are selected does nothing except a warning haptic.

#### Reveal button

A circular button labelled `REVEAL` sits in the bottom-right corner, inside the empty hub of the ring (gold background, ink text). It is dimmed and does nothing when no cards are selected.

### Draw screen — reveal phase

When REVEAL is tapped with 1–12 cards selected:

1. The reading is saved (see Data Model).
2. The ring and the REVEAL button animate off screen toward the bottom-right corner.
3. The selected cards move from the tray into the spread layout (see "Spread layout" below), still face-down.
4. The cards flip face-up one at a time in selection order, about 150 ms apart, each with a 3D flip around its vertical axis and a medium haptic.

#### Spread layout

The spread fills the available screen area. Cards are placed in rows, left to right, top to bottom, in selection order. An incomplete last row is centered.

| Cards | Columns | Rows |
|---|---|---|
| 1 | 1 | 1 |
| 2 | 2 | 1 |
| 3 | 3 | 1 |
| 4 | 2 | 2 |
| 5–9 | 3 | 2–3 |
| 10–12 | 4 | 3 |

All cards in a spread are the same size: the largest 7:12 size at which the whole grid, its gaps, and the order numbers fit inside the safe area. A single card is capped at 70% of screen width.

- Each card's order number is shown above it in gold and is always upright.
- An upright card is drawn normally. A **reversed** card is the entire card face rotated 180°, including its index and name.

#### After the flip

Once all cards are face-up, two text buttons appear at the bottom: `NEW DRAW` (starts a new round: fresh shuffle and an empty tray) and `HISTORY`.

### History and Reading screens

**History (`/history`)**

- Lists saved readings, newest first.
- Each row shows the date and time (e.g. `Nov 21, 2026 · 4:52 PM`), the count (`5 cards`), and a row of small face-up thumbnails of the cards in order, with reversed cards rotated 180°.
- With no readings, the screen shows `No readings yet.` in muted text.
- Tapping a row opens `/reading/[id]`.

**Reading (`/reading/[id]`)**

- Header title is the reading's date.
- Shows the cards face-up in the same spread layout as the reveal phase, with order numbers and reversed orientation, without animation.
- A `DELETE` text button asks for confirmation with a native alert. On confirm, the reading is removed from storage and the app returns to History.
- If the id does not exist, the screen shows `Reading not found.` and does not crash.

## Data Model

### Entities

#### Card (static, bundled with the app)

78 cards defined as data in `src/data/deck.ts`. Each card has a stable `id`, a `name`, and a face definition.

- 22 Major Arcana: ids `major-00` … `major-21`
- 56 Minor Arcana: four suits (wands, cups, swords, pentacles) × 14 ranks (ace, 2–10, page, knight, queen, king), ids like `wands-ace`, `cups-07`, `swords-queen`

#### Reading (created by the user, persisted)

Stored with `@react-native-async-storage/async-storage` under the single key `unspoken:readings:v1`, as a JSON array, newest first:

```ts
type Reading = {
  id: string;          // unique
  createdAt: string;   // ISO 8601
  cards: { cardId: string; reversed: boolean }[];  // in selection order, 1–12 items
};
```

- All storage access lives in one module, `src/storage/readings.ts` (load all, add, delete).
- If the stored value is missing, the list is empty. If it is not valid JSON or not the expected shape, it is treated as empty and the app keeps working.
- If saving fails, the reveal still proceeds and a short message `Couldn't save this reading.` is shown.
- No personal or sensitive data is collected.

## API & Backend

- **Authentication:** None.
- **Database:** None. Local storage only (AsyncStorage, see Data Model).
- **Third-party APIs:** None. The app makes no network requests.

## Design & Branding

- **Color palette:** black background, off-white cards, ink lines, gold accent (exact values below).
- **Typography:** system font, uppercase with letter spacing for card names and buttons.
- **Style direction:** minimal and geometric. Each card is reduced to its single most essential symbol.

**Colors (use these exact values, defined once in `src/constants/theme.ts`)**

| Token | Value | Use |
|---|---|---|
| `background` | `#0B0B0C` | Every screen background |
| `card` | `#EFE9DC` | Card front and back surface |
| `ink` | `#141414` | Lines, glyphs and text on cards |
| `gold` | `#C8A24A` | Accent: one element per card face, order numbers, primary button |
| `muted` | `#8A857A` | Secondary text on the black background |

**Typography**: system font only. Card names and buttons are uppercase with letter spacing. No custom fonts.

**Card geometry**: aspect ratio 7:12 (width:height). Corner radius = 6% of card width. A thin ink border is inset from the card edge by 5% of card width, on both front and back.

**Status bar**: light content on all screens.

### The deck

All faces and the back are drawn with `react-native-svg`. No bitmap images.

#### Card face layout

Every face has three zones, top to bottom:

1. **Index** (top, centered, small): Roman numeral for Major Arcana (`0` for The Fool, `I` … `XXI`); for Minor Arcana `A`, `2`–`10`, `P`, `Kn`, `Q`, `K`.
2. **Glyph** (center, about 60% of card height): the geometric figure defined below.
3. **Name** (bottom, centered, uppercase): e.g. `THE MOON`, `ACE OF CUPS`, `QUEEN OF SWORDS`.

Glyphs are ink line drawings (uniform stroke, no fills except where stated). Each face uses gold for exactly one element, stated below.

#### Major Arcana glyphs

| # | Name | Glyph | Gold element |
|---|---|---|---|
| 0 | The Fool | A horizontal line from the left that stops at mid-card and drops straight down (a cliff edge), with a small circle floating above the edge | the circle |
| I | The Magician | A vertical line with a lemniscate (∞) above it | the lemniscate |
| II | The High Priestess | Two tall vertical pillars with a crescent between them | the crescent |
| III | The Empress | A circle resting on top of a cross (Venus form) | the circle |
| IV | The Emperor | A square with a smaller square centered inside it | the inner square |
| V | The Hierophant | A vertical line crossed by three horizontal bars that get wider toward the bottom | the top bar |
| VI | The Lovers | Two overlapping circles side by side | the lens-shaped overlap (filled) |
| VII | The Chariot | A square sitting on two small circles (wheels) | the two wheels |
| VIII | Strength | A wide upward-opening arc with a lemniscate above it | the lemniscate |
| IX | The Hermit | A tall vertical line (staff) with a small diamond at its top (lantern) | the diamond (filled) |
| X | Wheel of Fortune | A circle with eight spokes and a small inner circle | the inner circle |
| XI | Justice | A vertical line with a horizontal beam across the top and one small circle hanging from each end of the beam | the two hanging circles |
| XII | The Hanged Man | A horizontal line at the top, a vertical line hanging from it, ending in an inverted triangle with a small circle below | the small circle |
| XIII | Death | A horizontal line (horizon) with a half circle sitting on it, crossed by one long diagonal line | the half circle |
| XIV | Temperance | Two triangles, one pointing up (lower left) and one pointing down (upper right), joined by a diagonal line | the diagonal line |
| XV | The Devil | An inverted triangle with two short lines descending from it, each ending in a small circle | the inverted triangle |
| XVI | The Tower | A tall narrow rectangle split by a zigzag line, with the top segment shifted sideways | the zigzag |
| XVII | The Star | One large eight-pointed star with seven small dots around it | the large star |
| XVIII | The Moon | A crescent above two short vertical rectangles (towers) | the crescent |
| XIX | The Sun | A circle with twelve short radiating lines | the circle (filled) |
| XX | Judgement | A narrow triangle pointing down from the top edge (trumpet) with three short vertical lines rising from the bottom | the triangle |
| XXI | The World | A tall vertical ellipse with a small circle at its center and one dot near each of the four corners | the center circle |

#### Minor Arcana glyphs

**Suit marks**

| Suit | Mark |
|---|---|
| Wands | A vertical bar with one short diagonal tick near its top |
| Cups | A semicircle open at the top (a bowl) on a short stem |
| Swords | A tall thin isosceles triangle pointing up, with a short crossbar near its base |
| Pentacles | A circle with a dot at its center |

**Number cards (Ace–10)**: the suit mark is repeated N times in a fixed, symmetric arrangement for that N (like pips on playing cards). The same arrangement is used for all four suits. The Ace is one large mark. Gold element: on the Ace, the single mark; on 2–10, exactly one mark (the top-center or top-left one).

**Court cards**: one large outlined rank shape with the suit mark centered inside it.

| Rank | Shape |
|---|---|
| Page | Square |
| Knight | Triangle pointing up |
| Queen | Circle |
| King | Diamond (square rotated 45°) |

Gold element on court cards: the suit mark inside the shape.

#### Card back

One design for all 78 cards: the inset border, plus a centered motif of a circle inside a diamond inside a larger circle, with a short line extending from the motif to the top and bottom of the border. Ink lines only, no gold. The design must be **point-symmetric**: rotating the back 180° produces an identical image, so a reversed card cannot be told apart while face-down.

## Platform Targets

- [x] iOS (iPhone, portrait only, tested in Expo Go)
- [ ] Android
- [ ] Web

## Notifications & Background Tasks

None.

## Offline Behavior

The app is fully offline. Every feature works with no network connection, and all data stays on the device.

## Analytics & Monitoring

None. No tracking, no crash reporting.

## Constraints & Non-Goals

**Non-goals (do not build these)**

- No card meanings, keywords, or interpretations anywhere.
- No enlarged / zoomed card view.
- No text field for a question, no notes.
- No accounts, no network requests, no analytics.
- No tab bar. No light theme.

**Technical constraints**

- Follow `AGENTS.md`. Read the Expo SDK version from `package.json` and use the matching docs.
- Install packages only with `npx expo install`. Expected additions: `react-native-svg`, `expo-haptics`, `@react-native-async-storage/async-storage`. Everything must work in Expo Go (no custom native code, no development build).
- Gestures use `react-native-gesture-handler`; animations use `react-native-reanimated` and run on the UI thread.
- TypeScript throughout. `npx tsc --noEmit` and `npx expo lint` pass.
- Lock orientation to portrait. Respect safe areas.

## Acceptance Criteria

Each item can be checked by using the app on an iPhone in Expo Go.

**Launch and layout**

1. The app opens on a black screen showing a fan of face-down off-white cards curving around the bottom-right corner, a `REVEAL` button in that corner, a `History` button at the top-left, and the counter `0 / 12`.
2. There is no tab bar and no content from the Expo starter template anywhere in the app.

**Ring**

3. Dragging on the ring rotates the cards around the bottom-right corner, following the finger.
4. Flicking the ring makes it keep rotating and slow to a stop.
5. The ring can be rotated continuously in one direction through all 78 cards and back to the starting card without hitting an end.

**Selecting**

6. Tapping a ring card moves it with an animation to the tray at the top, shows the number `1` above it, and changes the counter to `1 / 12`. An empty gap remains in the ring where it was.
7. Selecting more cards places them in a straight horizontal row in pick order, numbered 1, 2, 3 …
8. With 12 cards selected, the whole row is visible on screen, with cards overlapping and later cards on top.
9. Tapping a 13th ring card does not select it; the counter stays `12 / 12`.
10. Tapping a tray card animates it back into its own gap in the ring, even after the ring has been rotated; the remaining tray cards renumber from 1 with no gap, and the counter decreases by one.
11. A drag that starts on a card rotates the ring and does not select that card.
12. With 0 cards selected, `REVEAL` is visibly dimmed and tapping it does nothing.

**Reveal**

13. Tapping `REVEAL` with N cards selected makes the ring and the button leave the screen, and arranges the N cards according to the "Spread layout" table.
14. The cards flip face-up one after another in order 1 → N.
15. Every face-up card shows an index at the top, a geometric glyph in the middle, and its name in uppercase at the bottom; each order number is shown above its card.
16. A reversed card appears fully upside-down (name at the top, upside-down), while its order number stays upright.
17. Across several draws, both upright and reversed cards appear.
18. For N = 1, 2, 3, 4, 5, 7, 9, 10 and 12, all cards and numbers are fully visible on screen with no overlap and no clipping.
19. Tapping `NEW DRAW` returns to the ring with an empty tray and `0 / 12`; cards drawn next are not the same sequence as before.
19a. Within one round the deck is not reshuffled: pick a card, return it, pick the card from that same slot again, and reveal — it is the same card. (Verifiable in code: shuffle runs only on launch and on `NEW DRAW`.)

**Cards**

20. No two of the 78 cards share the same name, and every card has a visible glyph (verifiable by reviewing `src/data/deck.ts` and drawing repeatedly).
21. All face-down cards look identical, and a face-down card looks the same when rotated 180°.
22. No card face shows more than one gold element.

**History and persistence**

23. After a reveal, `HISTORY` opens a list whose top row shows the current date and time, the correct card count, and thumbnails matching the cards just drawn, in the same order and orientation.
24. Tapping a row shows that reading's cards face-up in the same layout, order and orientation as when it was revealed.
25. After force-quitting Expo Go and reopening the app, all previously saved readings are still listed in History.
26. Tapping `DELETE` on a reading and confirming removes it from the list; cancelling keeps it. The deletion persists after a restart.
27. With no saved readings, History shows `No readings yet.`

**Robustness**

28. The app makes no network requests.
29. Selecting, returning, and revealing as fast as possible (including tapping during animations) never leaves a card stuck mid-flight, duplicated, or missing.