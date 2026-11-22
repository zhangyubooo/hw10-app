# Code Review — Unspoken vs. SPEC.md

**Scope:** all of `src/`, `app.json`, `package.json`, reviewed against `SPEC.md`.

**Method:** static review only. Nothing was run on a device or simulator, so every verdict below is derived from reading the code and working the geometry through by hand (for a 393 × 852 pt iPhone and a 375 × 667 pt iPhone SE). Findings that need a device to confirm say so.

**Tooling checks run:** `npx tsc --noEmit` passes, `npx expo lint` passes, `npx expo install --check` reports "Dependencies are up to date". Installed: Expo 58.0.26, Reanimated 4.7.1, Gesture Handler 3.3.0, react-native-svg 15.16.0.

**Summary:** all 30 acceptance criteria pass on a code reading. There is one real bug outside the criteria wording (finding 31, a returning card slides sideways across the tray), and a cluster of rendering-sharpness warnings (findings 39–44), the most important being that revealed faces are not pixel-aligned and rotated cards have no edge antialiasing.

Legend: **[PASS]** implemented correctly, **[FAIL]** wrong or broken, **[WARN]** works but has a risk, a quality problem or needs device confirmation.

---

## A. Acceptance criteria (in spec order)

### Launch and layout

1. **[PASS] AC 1 — launch screen.** Black background (`src/app/index.tsx:327-331`), ring centred on the bottom-right corner (`src/utils/ring-geometry.ts:29-30`, `src/components/ring.tsx:144`), `REVEAL` button in the corner (`index.tsx:234-255`), `History` button at the top-left inside the safe area (`index.tsx:303-306`), counter rendered as `{tray.length} / {MAX_CARDS}` → `0 / 12` (`index.tsx:257-263`). The button's farthest corner is about 168 pt from the screen corner and the hub radius is about 204 pt, so it sits inside the empty hub.

2. **[PASS] AC 2 — no tab bar, no starter content.** One `Stack` with three screens (`src/app/_layout.tsx:26-40`); `src/app/` contains only `index`, `history`, `reading/[id]`. No template screens or components remain in `src/`. Leftovers outside the running app are listed in finding 37.

### Ring

3. **[PASS] AC 3 — drag rotates around the corner.** `usePanGesture.onUpdate` measures the finger's angle around `(cx, cy)` with `atan2`, unwraps the ±π jump and adds the delta to `rotation` (`ring.tsx:86-94`). The whole wheel is one rotated view (`ring.tsx:135-137`).

4. **[PASS] AC 4 — inertia.** On release the angular velocity is computed correctly as `(r × v) / |r|²` and handed to `withDecay` (`ring.tsx:95-112`). A touch on a spinning ring cancels the decay (`ring.tsx:82`).

5. **[PASS] AC 5 — endless ring.** `rotation` is never clamped; hit-testing normalises it with a double modulo (`ring-geometry.ts:60`) and the flying card normalises its own angle (`src/components/flying-card.tsx:149-151`). See finding 32 for a visual seam where the circle closes.

### Selecting

6. **[PASS] AC 6 — pick.** A tap resolves to a slot (`index.tsx:167-184`), the reducer appends it to `tray` (`index.tsx:75-79`), the ring card is hidden with `opacity: 0` (`ring.tsx:41,150`) and a `FlyingCard` animates from the slot's live position to the tray (`flying-card.tsx:105-112,142-165`). Number and counter update from `tray`.

7. **[PASS] AC 7 — straight row in pick order.** One shared `trayY`, x from `trayCenterX(index, …)` (`src/utils/layout.ts:71-83`), label is `index + 1` (`flying-card.tsx:275`).

8. **[PASS] AC 8 — 12 cards fit, overlapping, later on top.** Step is `min(cardWidth + 8, (available − cardWidth) / (count − 1))` (`layout.ts:80`); at 393 pt wide that is about 26 pt for 12 cards, row width 361 pt. `zIndex: index + 1` puts later cards on top (`flying-card.tsx:213,224`).

9. **[PASS] AC 9 — 13th card refused.** `handleRingTap` plays the warning haptic and returns (`index.tsx:178-181`); the reducer independently refuses when `tray.length >= MAX_CARDS` (`index.tsx:77`).

10. **[PASS] AC 10 — return to its own gap.** The card's home position is derived every frame from the live `rotation` shared value (`flying-card.tsx:144-148`), so it lands in its slot wherever the ring is. Remaining cards re-index and slide closed (`flying-card.tsx:115-117`). The flight itself has a visible glitch: see finding 31.

11. **[PASS] AC 11 — a drag does not select.** `useCompetingGestures(pan, tap)` with pan `minDistance: 6` and tap `maxDistance: 10` (`ring.tsx:74-77,115-117,128`): once the pan activates, the tap is cancelled.

12. **[PASS] AC 12 — REVEAL dimmed and inert at 0 cards.** `disabled={!canReveal}`, `opacity: 0.3` (`index.tsx:216,242,248,370-372`), plus guards in `handleReveal` and the reducer (`index.tsx:200,91`).

### Reveal

13. **[PASS] AC 13 — ring leaves, cards form the spread.** `exit` animates 0 → 1 and translates the ring and the button by `1.15 × radius` toward the corner (`index.tsx:123-127,211-214`, `ring.tsx:130-133`). Columns match the spec table exactly (`layout.ts:11-16`): 1→1, 2→2, 3→3, 4→2, 5–9→3, 10–12→4; an incomplete last row is centred (`layout.ts:53-55`).

14. **[PASS] AC 14 — flips in order.** `withDelay(630 + index × 150, withTiming(1, 420 ms))` (`flying-card.tsx:120-132`), `rotateY` with `perspective: 700` (`flying-card.tsx:191-211`), one medium haptic as each flip starts (`flying-card.tsx:135-140`). Flips overlap (420 ms long, 150 ms apart), which reads as a cascade and is within "about 150 ms apart".

15. **[PASS] AC 15 — index, glyph, name, order number.** `CardFace` draws the index at the top, the glyph group at the centre and the uppercased name at the bottom (`src/components/card-art.tsx:98-134`); the order number is a separate label above the card (`flying-card.tsx:180-189,271-276`).

16. **[PASS] AC 16 — reversed is fully upside-down, number upright.** The whole `CardFace` is wrapped in a 180° rotated view (`flying-card.tsx:256-258`); the number is a sibling outside the card's transform.

17. **[PASS] AC 17 — both orientations occur.** `reversed: Math.random() < 0.5` per card (`src/data/deck.ts:471`).

18. **[PASS] AC 18 — everything fits for N = 1, 2, 3, 4, 5, 7, 9, 10, 12.** `computeSpread` takes the smaller of the width and height limits, reserving 20 pt per row for the number and 10 pt gaps (`layout.ts:38-43`), inside an area that excludes the safe areas, the top bar and the bottom bar (`index.tsx:145-156`). Worked through for both screen sizes: no overlap or clipping (e.g. N = 12 → 82 pt cards on 393 × 852, 78 pt on 375 × 667; N = 1 capped at 70% width).

19. **[PASS] AC 19 — NEW DRAW.** `newDraw` returns `newRound(round + 1)` with a fresh shuffle, empty tray and `phase: 'select'` (`index.tsx:99-100,58-68`). The round number is part of each card's key, so no flying card survives (`index.tsx:275`).

20. **[PASS] AC 19a — no reshuffle within a round.** `shuffleDeck()` is called only from `newRound` (`index.tsx:61`), which runs as the reducer initialiser (`index.tsx:114`) and on `newDraw`. `pick`, `unpick` and `returned` only edit `tray` / `returning`; `slots` is never touched.

### Cards

21. **[PASS] AC 20 — 78 unique names, every card has a glyph.** 22 majors (`deck.ts:134-302`) plus 4 suits × (ace + 9 numbers + 4 courts) (`deck.ts:414-437`). Ids follow the spec (`major-00`, `cups-07`, `swords-queen`). Every glyph was checked against the spec tables, including the arc sweep directions (Strength opens upward, Death's half circle sits on the horizon, the crescent's horns point right, the Lovers lens is the true intersection at y = ±12.69).

22. **[PASS] AC 21 — identical, point-symmetric backs.** One `CardBack` for every card; every element is centred on (35, 60) and symmetric under 180° rotation (`card-art.tsx:143-162`). Ink only. Motif matches the spec: circle (r 8) inside a diamond inside a circle (r 18), with lines to the top and bottom border.

23. **[PASS] AC 22 — one gold element per face.** Each major marks exactly the element named in the spec (the Chariot's two wheels and Justice's two circles are each one element per the spec). Number cards colour only the first pip, which is the top-centre or top-left one (`deck.ts:386`); aces and courts colour the suit mark (`deck.ts:420,431`).

### History and persistence

24. **[PASS] AC 23 — History row.** `loadReadings` runs on focus (`src/app/history.tsx:52-66`) and is queued behind the save (`src/storage/readings.ts:76-82`), so the new reading is always there. Date format `Nov 21, 2026 · 4:52 PM` (`src/utils/format.ts:11-18`), count (`format.ts:21-23`), thumbnails in order with reversed ones rotated (`history.tsx:31-39`).

25. **[PASS] AC 24 — reopen as the same spread.** `SpreadView` uses the same `computeSpread`, order and orientation (`src/components/spread-view.tsx:19-21,33-53`). Card size can differ slightly from the reveal because the available area differs (native header and DELETE footer instead of the draw screen's bars); the layout rules are identical.

26. **[PASS] AC 25 — persistence.** AsyncStorage under `unspoken:readings:v1`, JSON array, newest first (`readings.ts:13,94-100`).

27. **[PASS] AC 26 — delete.** Native `Alert` with Cancel / destructive Delete (`src/app/reading/[id].tsx:60-65`), removal is written to storage (`readings.ts:103-109`), then the screen goes back (`[id].tsx:44-58`). A failed delete shows an alert and re-enables the button.

28. **[PASS] AC 27 — empty state.** `No readings yet.` in muted text (`history.tsx:74-81`).

### Robustness

29. **[PASS] AC 28 — no network.** No `fetch`, `XMLHttpRequest`, `WebSocket` or URL anywhere in `src/`; no networking dependency is imported.

30. **[PASS] AC 29 — fast tapping.** Each pulled card is a single `FlyingCard` instance keyed by round and slot for its whole life, and every reducer transition is guarded (`index.tsx:73-102`): a slot in `tray` or `returning` cannot be picked again, `unpick` requires membership, `returned` requires membership. Animations start from the current value, so a card tapped mid-flight turns around; `returned` fires only when the home flight actually finishes (`flying-card.tsx:107-110`). I could not construct a sequence that strands, duplicates or loses a card. One theoretical edge is in finding 33.

---

## B. Bugs and logic errors

31. **[FAIL] A returning card slides sideways across the tray before flying home.** For a card in `returning`, `index` is −1 and the screen passes `trayCenterX(Math.max(index, 0), tray.length, …)` — the position of tray slot 0 (`index.tsx:281-287`). `FlyingCard` animates `trayCenterX` to that value unconditionally (`flying-card.tsx:115-117`) in 260 ms with an ease-out, while the home flight uses a slow-start ease-in-out over 380 ms. After about 130 ms the flight is still roughly 90% "in the tray", so the card has moved most of the way to the first tray position before it heads to the ring. Returning the rightmost of 12 cards moves it about 280 pt left, underneath the other cards (`zIndex` drops to 0). Returning the first card or an only card looks correct, which is why this is easy to miss. Fix direction: freeze `trayCenterX` once `inTray` is false. Related: the number label becomes an empty string immediately on unpick (`flying-card.tsx:275`), so it vanishes instead of fading with the `label` opacity.

32. **[WARN] Two cards are hidden where the ring closes, and one sits fully on top.** Cards are stacked in slot order (`ring.tsx:149-151`), so slot 77 overlaps both slot 76 and slot 0. With cards about 87 pt wide and about 22 pt apart at mid radius, slots 0 and 1 are completely covered by slot 77 and slot 2, and slot 2 shows only a sliver. Those cards cannot be seen or tapped until a neighbour is pulled, and once per revolution a single un-overlapped card passes by. Hit-testing is consistent with what is drawn (`ring-geometry.ts:72`), so nothing mis-selects. Derived from geometry; confirm on device.

33. **[WARN] The save is a side effect outside the guarded reducer.** `handleReveal` creates and saves the reading itself (`index.tsx:199-205`) using `phase` from its render closure. If it ever ran twice before a re-render, two readings with different ids would be saved. React flushes press updates synchronously, so this should not happen from real taps; a ref guard would make it impossible.

34. **[WARN] Storage rewrites drop anything that failed validation.** `addReading` and `deleteReading` write back the *parsed* list (`readings.ts:96-98,105-107`). If the stored value is corrupt, or holds entries this version rejects, the next save or delete permanently replaces it. This matches the spec's "treated as empty", but it turns a read-time tolerance into data loss.

---

## C. Error handling

35. **[PASS] Storage failures are handled at every call site.** Save failure → reveal proceeds and `Couldn't save this reading.` shows for 4 s (`index.tsx:204,129-133,307-311`). Load failure → message instead of a crash (`history.tsx:59-61`, `[id].tsx:36-38`). Invalid JSON, wrong shape, unknown card ids, duplicate ids → dropped (`readings.ts:29-71`). Unknown `id` param → `Reading not found.` (`[id].tsx:67-79`). Haptic rejections are swallowed (`src/utils/haptics.ts:5-16`). Operations are serialised through a promise queue so a save and a delete cannot interleave (`readings.ts:76-82`).

36. **[WARN] Accessibility gaps.** Ring cards are not accessibility elements — picking works only through gesture geometry, so VoiceOver cannot draw a card (`ring.tsx:27-47`). During the reveal the face-up cards have no label naming the card or its orientation, and the disabled pressable still announces "Card N, return to the ring" (`flying-card.tsx:262-268`). `SpreadView` does label its cards (`spread-view.tsx:46-47`).

---

## D. Code quality

37. **[WARN] Starter-template leftovers outside `src/`.** `README.md` is still the `create-expo-app` readme. `package.json` keeps template dependencies never imported in `src/`: `@expo/ui`, `expo-device`, `expo-font`, `expo-glass-effect`, `expo-image`, `expo-symbols`, `expo-system-ui`, `expo-web-browser`, `react-dom`, `react-native-web`. `app.json` keeps Android and web blocks (`web.output: "server"`) for an iOS-only app, and the icon and splash assets are the Expo defaults.

38. **[WARN] Small duplications and unclear names.**
    - The order-number text style is defined twice with identical values (`flying-card.tsx:293-305`, `spread-view.tsx:66-74`), and the `reversed` 180° style three times (`flying-card.tsx:290`, `spread-view.tsx:75`, `history.tsx:146`).
    - The corner-exit transform is written twice (`index.tsx:211-214`, `ring.tsx:130-133`).
    - `BOTTOM_BAR_HEIGHT = 56` (`index.tsx:24`) and the reading footer's `height: 56` (`[id].tsx:122`) are the same value kept in two places; `#17171A` and `#2A2926` (`history.tsx:124,152`) are colours outside `theme.ts`, which the spec says defines colours once.
    - `SpreadTarget`'s `width` is the card width, and `flight` / `toSpread` / `flip` are three independent 0–1 progress values blended in one derived value (`flying-card.tsx:142-165`); correct, but dense enough to deserve the comment it has.
    - `emptySlots` is a new array on every render (`index.tsx:217`), so `memo(Ring)` relies on the React Compiler to be effective.

---

## E. Expo SDK 58, Reanimated and Gesture Handler practices

39. **[PASS] Current APIs used correctly.** Gesture Handler 3 hook API (`usePanGesture`, `useTapGesture`, `useCompetingGestures`, `onDeactivate` with `e.canceled`) verified against the installed type definitions; `GestureHandlerRootView` at the root (`_layout.tsx:23`). Reanimated 4: `scheduleOnRN` from `react-native-worklets` instead of the removed `runOnJS` pattern, `.get()` / `.set()` accessors (compatible with the enabled React Compiler), all motion driven by shared values on the UI thread, only `transform` and `opacity` animated. Portrait lock and dark style are in `app.json`; status bar is light (`_layout.tsx:25`). All packages are Expo Go compatible and version-aligned.

40. **[WARN] All 78 ring cards are always mounted.** Each is its own `Svg` with seven elements (`ring.tsx:149-151`), about three quarters of them permanently off-screen. Rotation stays cheap because only the parent transform changes, but mount cost and layer memory are paid for every card. The spec allows skipping far-off cards; this does not.

---

## F. Rendering quality on a high-density iPhone

react-native-svg rasterises each `Svg` once at its laid-out size × screen scale. Any ancestor transform afterwards resamples that bitmap rather than redrawing the vectors, so sharpness depends on drawing at the final size and landing on whole pixels. These findings need a device to judge severity.

41. **[WARN] Revealed faces are drawn at the right size but not on the pixel grid.** The face is rendered at its final spread width and the two scales cancel to exactly 1 (`flying-card.tsx:199-210,244-258`) — good. But its position is a transform built from unrounded values: `geo.cardWidth` is fractional (about 87.1 pt), and spread centres are fractional (`layout.ts:47,55-58`); for 12 cards on a 393 pt screen the row starts at x = 17.5 pt, which is 52.5 px at 3×. A half-pixel offset makes the compositor blend neighbouring pixels, softening the thin border, glyph strokes and the name text. The Reading screen positions the same faces with `left` / `top` (`spread-view.tsx:37-40`), which layout rounds to pixels, so the same reading may look crisper there than at the reveal. Fix direction: snap the spread origin with `PixelRatio.roundToNearestPixel`.

42. **[WARN] Rotated cards have hard, un-antialiased edges.** The card surface fills the entire `Svg` bounds (`card-art.tsx:29`), so the card's straight edges are the layer's edges, and iOS does not antialias layer edges under rotation by default. Every ring card is rotated (`ring.tsx:40`, plus the wheel's own rotation), so the off-white edges against black are likely to look stair-stepped; the same applies to cards mid-flight and mid-flip. Fix direction: leave a transparent margin inside the SVG so the edge is inside the bitmap.

43. **[WARN] Card backs are never shown at the size they were drawn.** The flying card's back is rasterised at 2× the ring card size and scaled down (`flying-card.tsx:34,215-216,238`). In the tray it is permanently minified about 2.3× with plain linear filtering, which can make the thin lines shimmer or soften. In a one-card spread it is *magnified* about 1.6× (174 pt bitmap shown at 275 pt), so the back is visibly soft for the second or so before it flips. Two- to twelve-card spreads stay at or below the drawn size.

44. **[WARN] History thumbnails are too small for the full face.** At 24 pt wide (`history.tsx:12,36`) the name is about 1.7 pt tall and the border stroke about 0.6 px, so both render as grey noise rather than detail. A thumbnail variant without the name and border, or a larger thumbnail, would look cleaner.

45. **[WARN] Card names get very small in dense spreads.** The name is 4.9 units in a 70-unit-wide card (`card-art.tsx:124`): about 5.7 pt in a 12-card spread and about 7.8 pt in a 9-card spread. It is vector text and stays sharp, but it is near the limit of legibility.

46. **[PASS] No bitmap sources, correct card geometry.** Everything is drawn with `react-native-svg` from a 70 × 120 view box (7:12); corner radius is 6% of the width and the border inset 5% (`card-art.tsx:18-22`). Text is real SVG text, so it rasterises at device scale. Colours match the spec values exactly (`src/constants/theme.ts:2-13`).
