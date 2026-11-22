import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { FlyingCard, type SpreadTarget } from '@/components/flying-card';
import { Ring } from '@/components/ring';
import { TextButton } from '@/components/text-button';
import { TitleScreen } from '@/components/title-screen';
import { ButtonText, Colors, MAX_CARDS, Spacing } from '@/constants/theme';
import { getCard, shuffleDeck, type DrawnCard } from '@/data/deck';
import { addReading, createReading } from '@/storage/readings';
import { hapticLight, hapticWarning } from '@/utils/haptics';
import { cardSize, computeSpread, numberMetrics, trayCenterX, type Spread } from '@/utils/layout';
import { ringGeometry, slotAtPoint } from '@/utils/ring-geometry';

const TOP_BAR_HEIGHT = 44;
const BOTTOM_BAR_HEIGHT = 56;
const REVEAL_SIZE = 88;
const SAVE_ERROR_MS = 4000;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

const RING_EXIT_MS = 520;
/** The ring's entrance: out of the corner, turning into place as it arrives. */
const RING_ENTER_MS = 750;
const RING_ENTER_TURN = 70;
/** The counter and REVEAL fade in as the ring settles. */
const CHROME_DELAY_MS = 500;
const CHROME_FADE_MS = 350;

/**
 * The title is shown once per cold launch. Module state lasts exactly as long
 * as the JS runtime, so it survives navigation and new draws but not a restart.
 */
let titleDismissed = false;

// ---------------------------------------------------------------------------
// Round state
// ---------------------------------------------------------------------------

type RoundState = {
  /** Increments on every new round; keys the flying cards. */
  round: number;
  /** The shuffled deck: `slots[i]` is the card sitting in ring slot i. Fixed for the round. */
  slots: DrawnCard[];
  /** Ring slots of the selected cards, in pick order. */
  tray: number[];
  /** Ring slots of cards currently flying back home. */
  returning: number[];
  phase: 'select' | 'reveal';
  /** True once the ring has finished its entrance and can be touched. */
  entered: boolean;
  /** True once every card in the spread is face-up. */
  flipped: boolean;
  saveFailed: boolean;
  /**
   * The previous round's revealed cards, in order, while they animate away
   * after NEW DRAW. They are no longer part of the round, only of the picture.
   */
  leaving: { round: number; cards: { slot: number; drawn: DrawnCard }[] } | null;
};

type RoundAction =
  | { type: 'pick'; slot: number }
  | { type: 'unpick'; slot: number }
  | { type: 'returned'; slot: number }
  | { type: 'entered' }
  | { type: 'reveal' }
  | { type: 'flipped' }
  | { type: 'saveFailed' }
  | { type: 'saveErrorShown' }
  | { type: 'newDraw' }
  | { type: 'left' };

/** The deck is shuffled here and nowhere else: once per round. */
function newRound(round: number): RoundState {
  return {
    round,
    slots: shuffleDeck(),
    tray: [],
    returning: [],
    phase: 'select',
    entered: false,
    flipped: false,
    saveFailed: false,
    leaving: null,
  };
}

// Every transition is guarded, so taps that arrive late or twice (during an
// animation, after the phase changed) are simply ignored and can never
// duplicate a card or lose one.
function reducer(state: RoundState, action: RoundAction): RoundState {
  switch (action.type) {
    case 'pick': {
      const taken = state.tray.includes(action.slot) || state.returning.includes(action.slot);
      if (state.phase !== 'select' || taken || state.tray.length >= MAX_CARDS) return state;
      return { ...state, tray: [...state.tray, action.slot] };
    }
    case 'unpick':
      if (state.phase !== 'select' || !state.tray.includes(action.slot)) return state;
      return {
        ...state,
        tray: state.tray.filter((slot) => slot !== action.slot),
        returning: [...state.returning, action.slot],
      };
    case 'returned':
      if (!state.returning.includes(action.slot)) return state;
      return { ...state, returning: state.returning.filter((slot) => slot !== action.slot) };
    case 'entered':
      return state.entered ? state : { ...state, entered: true };
    case 'reveal':
      if (state.phase !== 'select' || state.tray.length === 0) return state;
      return { ...state, phase: 'reveal' };
    case 'flipped':
      return state.phase === 'reveal' ? { ...state, flipped: true } : state;
    case 'saveFailed':
      return { ...state, saveFailed: true };
    case 'saveErrorShown':
      return { ...state, saveFailed: false };
    case 'newDraw':
      // The new round starts at once, with a full ring; the old spread is
      // handed over to `leaving` so it can animate out on top of it.
      if (state.phase !== 'reveal') return state;
      return {
        ...newRound(state.round + 1),
        leaving: {
          round: state.round,
          cards: state.tray.map((slot) => ({ slot, drawn: state.slots[slot] })),
        },
      };
    case 'left':
      return state.leaving ? { ...state, leaving: null } : state;
  }
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function DrawScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const geo = useMemo(() => ringGeometry(width, height), [width, height]);

  const [state, dispatch] = useReducer(reducer, 0, newRound);
  const { slots, tray, returning, phase, leaving } = state;
  const revealing = phase === 'reveal';

  const [started, setStarted] = useState(titleDismissed);
  const dismissTitle = () => {
    titleDismissed = true;
    setStarted(true);
  };

  /** The ring is off screen behind the title and during a reveal. */
  const ringAway = !started || revealing;

  /** Ring rotation in degrees. */
  const rotation = useSharedValue(0);
  /** 0 = ring on screen, 1 = ring gone toward the corner. */
  const exit = useSharedValue(1);
  /** Opacity of the History button: it fades in once, after the title. */
  const historyIn = useSharedValue(0);
  /** Opacity of the counter and REVEAL: they fade in after every entrance. */
  const chromeIn = useSharedValue(0);

  const handleEntered = useCallback(() => {
    dispatch({ type: 'entered' });
  }, []);

  // One entrance for both the first appearance and every NEW DRAW: the ring
  // comes out of the corner while turning into place, then the controls fade
  // in. The ring cannot be touched until it has arrived (`entered`), so the
  // turn is never interrupted and a tap never lands on a moving card.
  useEffect(() => {
    if (ringAway) {
      exit.set(withTiming(1, { duration: RING_EXIT_MS, easing: EASE_IN_OUT }));
      chromeIn.set(withTiming(0, { duration: 200 }));
      return;
    }
    const settle = { duration: RING_ENTER_MS, easing: EASE_OUT };
    const home = rotation.get();
    rotation.set(home - RING_ENTER_TURN);
    rotation.set(withTiming(home, settle));
    exit.set(
      withTiming(0, settle, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(handleEntered);
      }),
    );
    const fadeIn = () =>
      withDelay(CHROME_DELAY_MS, withTiming(1, { duration: CHROME_FADE_MS, easing: EASE_OUT }));
    historyIn.set(fadeIn());
    chromeIn.set(fadeIn());
  }, [chromeIn, exit, handleEntered, historyIn, ringAway, rotation]);

  useEffect(() => {
    if (!state.saveFailed) return;
    const timer = setTimeout(() => dispatch({ type: 'saveErrorShown' }), SAVE_ERROR_MS);
    return () => clearTimeout(timer);
  }, [state.saveFailed]);

  // --- Layout ---------------------------------------------------------------

  const sideMargin = Spacing.md;
  const topBarBottom = insets.top + TOP_BAR_HEIGHT;
  const trayCard = cardSize(width * 0.19);
  const trayNumber = numberMetrics(trayCard.width);
  const trayTop = topBarBottom + Spacing.sm + trayNumber.height;
  const trayY = trayTop + trayCard.height / 2;
  const trayMargin = sideMargin + Math.max(insets.left, insets.right);

  const bottomInset = Math.max(insets.bottom, Spacing.md);
  const spreadArea = {
    x: sideMargin + insets.left,
    y: topBarBottom,
    width: width - sideMargin * 2 - insets.left - insets.right,
    height: height - bottomInset - BOTTOM_BAR_HEIGHT - topBarBottom,
  };
  const spread = revealing ? computeSpread(tray.length, spreadArea, width) : null;
  const leavingSpread = leaving ? computeSpread(leaving.cards.length, spreadArea, width) : null;

  // --- Actions --------------------------------------------------------------

  // The ring's gesture runs on the UI thread and calls back with a tap point.
  // It keeps one stable callback; the latest state is read through this ref.
  const latest = useRef({ state, geo });
  useEffect(() => {
    latest.current = { state, geo };
  });

  const handleRingTap = useCallback((x: number, y: number, ringRotation: number) => {
    const { state: now, geo: ring } = latest.current;
    if (now.phase !== 'select') return;
    const slot = slotAtPoint(
      x,
      y,
      ringRotation,
      ring,
      (s) => !now.tray.includes(s) && !now.returning.includes(s),
    );
    if (slot === null) return;
    if (now.tray.length >= MAX_CARDS) {
      hapticWarning();
      return;
    }
    hapticLight();
    dispatch({ type: 'pick', slot });
  }, []);

  const handleTrayPress = useCallback((slot: number) => {
    hapticLight();
    dispatch({ type: 'unpick', slot });
  }, []);

  const handleReturned = useCallback((slot: number) => {
    dispatch({ type: 'returned', slot });
  }, []);

  const handleAllFlipped = useCallback(() => {
    dispatch({ type: 'flipped' });
  }, []);

  const handleAllLeft = useCallback(() => {
    dispatch({ type: 'left' });
  }, []);

  // A round is saved at most once, even if this ran twice before a re-render.
  const savedRound = useRef<number | null>(null);

  const handleReveal = () => {
    if (phase !== 'select' || tray.length === 0) return;
    if (savedRound.current === state.round) return;
    savedRound.current = state.round;
    const reading = createReading(tray.map((slot) => slots[slot]));
    // The reveal never waits on storage and never fails because of it.
    dispatch({ type: 'reveal' });
    addReading(reading).catch(() => dispatch({ type: 'saveFailed' }));
  };

  const openHistory = () => router.push('/history');

  // --- Render ---------------------------------------------------------------

  const revealStyle = useAnimatedStyle(() => {
    const offset = exit.get() * geo.exitDistance;
    return {
      opacity: chromeIn.get(),
      transform: [{ translateX: offset }, { translateY: offset }],
    };
  });
  const counterStyle = useAnimatedStyle(() => ({ opacity: chromeIn.get() }));
  const historyStyle = useAnimatedStyle(() => ({ opacity: historyIn.get() }));

  const canReveal = !revealing && tray.length > 0;
  const emptySlots = [...tray, ...returning];

  const spreadTarget = (layout: Spread | null, index: number): SpreadTarget | null => {
    const center = layout?.centers[index];
    if (!layout || !center) return null;
    return {
      x: center.x,
      y: center.y,
      width: layout.cardWidth,
      height: layout.cardHeight,
      numberSize: layout.numberSize,
      numberHeight: layout.numberHeight,
    };
  };

  // Every card that is out of the ring. The previous round's cards keep their
  // keys, so the same components that were revealed are the ones that leave.
  const flying = [
    ...(leaving?.cards ?? []).map(({ slot, drawn }, index) => ({
      key: `${leaving?.round}-${slot}`,
      slot,
      drawn,
      index,
      count: leaving?.cards.length ?? 0,
      inTray: true,
      leaving: true,
      spread: spreadTarget(leavingSpread, index),
    })),
    ...tray.map((slot, index) => ({
      key: `${state.round}-${slot}`,
      slot,
      drawn: slots[slot],
      index,
      count: tray.length,
      inTray: true,
      leaving: false,
      spread: spreadTarget(spread, index),
    })),
    ...returning.map((slot) => ({
      key: `${state.round}-${slot}`,
      slot,
      drawn: slots[slot],
      index: -1,
      count: tray.length,
      inTray: false,
      leaving: false,
      spread: null,
    })),
  ];

  return (
    <View style={styles.screen}>
      <Ring
        geo={geo}
        rotation={rotation}
        exit={exit}
        emptySlots={emptySlots}
        enabled={!revealing && state.entered}
        onTap={handleRingTap}
      />

      <Animated.View
        style={[
          styles.revealWrap,
          { right: Spacing.lg + insets.right, bottom: bottomInset + Spacing.xs },
          revealStyle,
        ]}>
        <Pressable
          onPress={handleReveal}
          disabled={!canReveal}
          accessibilityRole="button"
          accessibilityLabel="Reveal"
          accessibilityState={{ disabled: !canReveal }}
          style={({ pressed }) => [
            styles.reveal,
            !canReveal && styles.revealDimmed,
            pressed && styles.revealPressed,
          ]}>
          <Text allowFontScaling={false} style={styles.revealText}>
            REVEAL
          </Text>
        </Pressable>
      </Animated.View>

      {!revealing ? (
        <Animated.Text
          style={[
            styles.counter,
            { top: trayTop + trayCard.height + Spacing.sm + Spacing.xs },
            counterStyle,
          ]}
          accessibilityLabel={`${tray.length} of ${MAX_CARDS} cards selected`}>
          {tray.length} / {MAX_CARDS}
        </Animated.Text>
      ) : null}

      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {flying.map((item) => {
          const card = getCard(item.drawn.cardId);
          if (!card) return null;
          return (
            <FlyingCard
              key={item.key}
              slot={item.slot}
              card={card}
              reversed={item.drawn.reversed}
              index={item.index}
              inTray={item.inTray}
              trayX={trayCenterX(Math.max(item.index, 0), item.count, trayCard.width, width, trayMargin)}
              trayY={trayY}
              trayCard={trayCard}
              trayNumber={trayNumber}
              spread={item.spread}
              isLast={item.index === item.count - 1}
              leaving={item.leaving}
              geo={geo}
              rotation={rotation}
              exit={exit}
              onPress={handleTrayPress}
              onReturned={handleReturned}
              onAllFlipped={handleAllFlipped}
              onAllLeft={handleAllLeft}
            />
          );
        })}
      </View>

      <View
        style={[styles.topBar, { top: insets.top, left: sideMargin + insets.left, right: sideMargin + insets.right }]}
        pointerEvents="box-none">
        <Animated.View style={historyStyle}>
          <TextButton label="History" onPress={openHistory} textStyle={styles.historyText} />
        </Animated.View>
        {state.saveFailed ? (
          <Animated.Text entering={FadeIn.duration(200)} style={styles.saveError} accessibilityRole="alert">
            {"Couldn't save this reading."}
          </Animated.Text>
        ) : null}
      </View>

      {state.flipped ? (
        <Animated.View
          entering={FadeIn.duration(300)}
          exiting={FadeOut.duration(200)}
          style={[styles.bottomBar, { bottom: bottomInset }]}>
          <TextButton label="NEW DRAW" color={Colors.gold} onPress={() => dispatch({ type: 'newDraw' })} />
        </Animated.View>
      ) : null}

      {started ? null : <TitleScreen onDismiss={dismissTitle} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
    overflow: 'hidden',
  },
  topBar: {
    position: 'absolute',
    height: TOP_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyText: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: 0.5,
    textTransform: 'none',
  },
  saveError: {
    color: Colors.muted,
    fontSize: 13,
  },
  counter: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: Colors.muted,
    fontSize: 13,
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  revealWrap: {
    position: 'absolute',
  },
  reveal: {
    width: REVEAL_SIZE,
    height: REVEAL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealDimmed: {
    opacity: 0.3,
  },
  revealPressed: {
    opacity: 0.5,
  },
  revealText: {
    ...ButtonText,
    color: Colors.gold,
    fontSize: 15,
    letterSpacing: 3,
    // Letter spacing trails each glyph; nudge so the word looks centred.
    paddingLeft: 3,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: BOTTOM_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
