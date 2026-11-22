# Prompt log — Unspoken (15-113 HW10)

## AI tools used

- **Claude (desktop app, chat)** — environment setup help, learning React Native and Expo concepts.
- **Claude Code (terminal, with the Expo plugin `expo@claude-plugins-official`)** — the agentic build, the independent review, the fixes, and the final polish. Each of these was a separate, fresh session.

---

## 1. Learning prompts (Step 2)

Before writing the spec I asked these about the starter project:

1. "I have no React Native experience at all. Can you explain at a high level how these files come together into an app that runs?"

   What I learned: `package.json` hands control to Expo Router, which scans `src/app/` and turns each file into a screen; `_layout.tsx` is the shell around the screens; a screen is a function that returns JSX.

2. "What is the difference between React Native and a normal website? What is the difference between a View and a div?"

   What I learned: there is no browser; components become native iOS controls. Text must be inside `<Text>`, a `View` is Flexbox by default with a vertical direction, styles do not inherit, and a `View` neither scrolls nor responds to taps on its own.

3. "How do I add a button and a text input to a React Native screen? Please show a simple example and explain the useState Hook."

   Claude added a small demo to `src/app/index.tsx` (a `TextInput`, a greeting, and a tap counter) that I tried on my phone. What I learned: the UI is a function of state, and you change the UI by calling the setter, never by editing the screen directly. State lives only in memory, which is why persistence needs AsyncStorage.

4. "This project uses Expo Router. How do the files in src/app/ become screens? What does _layout.tsx do?"

   What I learned: file-based routing, `router.push` / `router.back`, dynamic routes like `[id].tsx`, and that `_layout.tsx` decides whether screens are tabs or a stack.

Setup questions along the way: whether to fill in the "Create a project" page on expo.dev (no, skip it), and what happens if the Mac sleeps during a build.

## 2. Choosing the idea

- "What app do you think I could make? I also really want it to look good, so it can be a UI/UX prototype piece in my portfolio."
- "Does the assignment restrict turning an earlier project that was never deployed into an app?"
- "So it is best if this app does not use the network?"
- "What can a purely local app be?"
- "What about drawing tarot cards?"

Claude's first suggestion for tarot was a small version: 22 cards, one card per draw, with meanings. I rejected that and described the design I wanted.

## 3. The design prompt (Step 3)

This is the key prompt. The interaction design is mine:

> "Card faces I design myself, typographic. I think the deck has to be complete, and it should not be limited to drawing one card: people can draw however many they want and then flip them together. Include upright and reversed too. The user does not type a question. Just like using tarot cards in real life, you silently hold the question in your mind and draw. Make the deck a ring, with a quarter of the ring showing on the phone. The user swipes to rotate the ring. Tap any card and it flies out to the top. People can draw as many as they like (1 to 12). If they picked too many, tapping a card again makes it fly back to its original position. When everything is chosen, one tap flips the cards: the whole phone screen is those cards turning over in order, with numbers. Visually I want a black background and off-white cards. Design all 78 faces first, in a minimal geometric style, using the most essential element of each card, with simple colors, and the card's name at the bottom. The backs must all be the same, with simple geometric lines, and must not show which way up the card is."

Follow-up decisions I made:

> "You can add a draw history. The ring's center is the bottom-right corner. No card meanings: only the face and the name. No zoomed view and no keywords. When cards are drawn, since the ring is still below, lay them out in a straight line in the space above, and if there are many they can overlap one on top of another. Then the person taps to flip (the flip button can be at the bottom right), the ring exits, and the drawn cards lay out into a spread arranged according to how many were drawn. The accent color can be gold. Reversed is the whole card rotated 180°."

> "Don't shuffle after every single draw. Shuffle only when everything has been drawn and a new round starts."

That last one exposed an ambiguity in the first draft of the spec ("new draw" could be read as "each card drawn"), so the Shuffle section was rewritten around the word "round" and a new acceptance criterion (19a) was added.

I wrote `SPEC.md` from these details (spread grid per card count, endless ring with inertia, the geometric definition of each of the 22 Major Arcana, the suit-mark system for the Minor Arcana) into the course's SPEC template.

## 4. Build prompt (Step 4, Claude Code, new session)

```
Read SPEC.md in this project. Implement the full mobile app exactly as specified.

This is an Expo project using Expo Router, so screens belong in src/app/.
Read AGENTS.md first and follow it. Check package.json for the exact Expo SDK
version and write code for that version, using the versioned docs rather than
memory.

Create all necessary files, components, and navigation. Remove the starter
template's screens and demo content as the spec says. Make sure readings are
persisted as specified. Avoid security risks for sensitive data. Include proper
error handling.

Do not edit SPEC.md. If the spec is ambiguous or something in it cannot be built
in Expo Go, make the most reasonable choice and list every such decision at the
end.

A dev server is already running in another terminal and I am testing on a
physical iPhone in Expo Go, so do not start another server. Verify your work
with `npx tsc --noEmit` and `npx expo lint`, and make sure the app starts
without errors and shows the Draw screen.
```

The agent ran for 13 minutes without intervention and reported 17 decisions it made where the spec was silent (for example: keeping all 78 ring cards mounted, wrapping long card names onto two lines, and how the ring's stacking order closes). I committed the result unchanged as `Raw agentic build output`.

## 5. Review prompt (Step 5, Claude Code, new session)

```
Review the React Native/Expo code in this project against the spec in SPEC.md.

For each acceptance criterion in the spec, verify whether the code actually
implements it correctly. Go through them one by one in order and cite the
criterion number.

Also check for:
- Bugs or logic errors
- Missing error handling
- Code quality issues (unclear naming, repeated code, etc.)
- Best practices for React Native, Expo SDK 58, Reanimated and Gesture Handler
- Rendering quality: anything that would make the SVG cards look blurry,
  pixelated or low-resolution on a high-density iPhone screen

Format your review as a numbered list of findings, each marked as [PASS],
[FAIL], or [WARN]. Be specific. Reference file names and line numbers.

Do not fix anything in this session. Do not modify any file other than
REVIEW.md. Report only.

Export the review as REVIEW.md at the root of the project.
```

I did not tell the reviewer what I had already found on the phone, to see what it would find on its own.

## 6. My own testing notes (manual intervention)

Before the review, I tested the raw build on my iPhone and wrote down five problems:

1. The place where the ring closes was visible; the first card should overlap the last.
2. Cards were low-resolution, with visible pixels.
3. On NEW DRAW the revealed cards vanished instantly; this needed an animation.
4. The bottom HISTORY button after the reveal should be removed.
5. The order number above each card was too small when few cards were drawn; it should scale with the card.

## 7. Fix prompt (Claude Code, new session)

```
Read SPEC.md and REVIEW.md. Fix the issues below in this Expo SDK 58 app.
Follow AGENTS.md. Do not edit SPEC.md or REVIEW.md.

From the review:
A. Finding 31: a card returning from the tray slides sideways to tray slot 0
   before flying home, and its number label vanishes instead of fading.
B. Findings 41-43: cards look pixelated on a 3x iPhone. Card faces and backs
   must be crisp at every size they are shown at (ring, tray, spread, mid-flight,
   mid-flip). Never display an SVG bitmap larger than it was rasterised, snap
   positions to whole pixels, and antialias the edges of rotated cards.
C. Finding 32: the visible seam where the ring closes. On screen, every card
   must overlap the previous one consistently, with no card sitting on top of
   both neighbours. A closed ring needs one discontinuity in stacking order, so
   keep that discontinuity in the off-screen part of the ring at all times as
   the ring rotates. Tap hit-testing must still pick the visually topmost card.
Also from the review: finding 33 (guard against a double save) and finding 44
(history thumbnails: draw a simplified face without the name and border).

From my own testing on the phone:
D. Tapping NEW DRAW makes the revealed cards vanish instantly. Animate them
   out (for example fade and move toward the bottom-right corner) while the
   ring slides back in.
E. Remove the bottom HISTORY button shown after the reveal. Keep NEW DRAW
   there and keep the top-left History button. This is a deliberate change
   from the spec.
F. The order number above each card is a fixed size that only suits 12 cards.
   Scale it with the card size in the spread and on the Reading screen, and
   keep the reserved row height consistent with it so nothing overlaps.

Do not start a dev server; one is already running. Verify with
`npx tsc --noEmit` and `npx expo lint`. At the end, list what you changed
for each item and anything you could not fully verify without a device.
```

I verified A–F on the phone and committed `Fixes after AI review`.

## 8. Polish prompt (Step 6, Claude Code, new session)

My request:

> "Don't make the Reveal in the bottom-right corner a round button; make it just text. The card back is a bit ugly, especially when the cards are stacked and only a sliver of the center pattern shows, so add a little shadow where the cards stack. Then add a launch animation: a launch screen with only the title, and tapping anywhere takes you into the main screen. Entering the main screen should be animated too: the deck rotates in from the bottom-right corner."

Prompt given to Claude Code:

```
Read SPEC.md. Make these visual changes to this Expo SDK 58 app. Follow
AGENTS.md. Do not edit SPEC.md or REVIEW.md. These are deliberate design
changes made after testing on the phone, so where they differ from the spec,
follow this prompt.

1. REVEAL button: remove the circular gold background. It becomes text only:
   the word REVEAL in gold, uppercase, letter-spaced, in the same position in
   the bottom-right corner. Keep the dimmed state when no cards are selected
   and keep a comfortable tap target (at least 44pt).

2. Card depth: when cards overlap (in the ring and in the tray), each card
   should cast a soft shadow onto the card beneath it so the stack reads as
   separate physical cards. Keep it subtle. The ring has 78 cards and must stay
   smooth while spinning, so choose a technique that is cheap to render, and do
   not reintroduce blurry or pixelated cards.

3. Title screen: on every cold launch, show a black screen with only the title
   UNSPOKEN centered (off-white, uppercase, wide letter spacing). Nothing else
   on screen. Tapping anywhere dismisses it with a fade and goes to the Draw
   screen. It is not shown again when returning from History or after NEW DRAW.

4. Entrance animation: when the Draw screen appears after the title screen,
   the ring enters from the bottom-right corner while rotating into place, then
   the History button, counter and REVEAL fade in. Use the same entrance when
   the ring comes back after NEW DRAW so the two feel consistent.

Do not start a dev server; one is already running. Verify with
`npx tsc --noEmit` and `npx expo lint`. At the end, list what you changed and
anything you could not verify without a device.
```

I gave Claude Code no other prompts and did not edit any code by hand.
