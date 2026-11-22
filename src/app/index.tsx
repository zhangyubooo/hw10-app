import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FlyingCard, type SpreadTarget } from '@/components/flying-card';
import { Ring } from '@/components/ring';
import { TextButton } from '@/components/text-button';
import { ButtonText, Colors, MAX_CARDS, Spacing } from '@/constants/theme';
import { getCard, shuffleDeck, type DrawnCard } from '@/data/deck';
import { addReading, createReading } from '@/storage/readings';
import { hapticLight, hapticWarning } from '@/utils/haptics';
import { NUMBER_HEIGHT, computeSpread, trayCenterX } from '@/utils/layout';
import { ringGeometry, slotAtPoint } from '@/utils/ring-geometry';

const TOP_BAR_HEIGHT = 44;
const BOTTOM_BAR_HEIGHT = 56;
const REVEAL_SIZE = 88;
const SAVE_ERROR_MS = 4000;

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
  /** True once every card in the spread is face-up. */
  flipped: boolean;
  saveFailed: boolean;
};

type RoundAction =
  | { type: 'pick'; slot: number }
  | { type: 'unpick'; slot: number }
  | { type: 'returned'; slot: number }
  | { type: 'reveal' }
  | { type: 'flipped' }
  | { type: 'saveFailed' }
  | { type: 'saveErrorShown' }
  | { type: 'newDraw' };

/** The deck is shuffled here and nowhere else: once per round. */
function newRound(round: number): RoundState {
  return {
    round,
    slots: shuffleDeck(),
    tray: [],
    returning: [],
    phase: 'select',
    flipped: false,
    saveFailed: false,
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
      return state.phase === 'reveal' ? newRound(state.round + 1) : state;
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
  const { slots, tray, returning, phase } = state;
  const revealing = phase === 'reveal';

  /** Ring rotation in degrees. */
  const rotation = useSharedValue(0);
  /** 0 = ring on screen, 1 = ring gone toward the corner. */
  const exit = useSharedValue(0);

  useEffect(() => {
    exit.set(
      withTiming(revealing ? 1 : 0, { duration: 520, easing: Easing.bezier(0.77, 0, 0.175, 1) }),
    );
  }, [exit, revealing]);

  useEffect(() => {
    if (!state.saveFailed) return;
    const timer = setTimeout(() => dispatch({ type: 'saveErrorShown' }), SAVE_ERROR_MS);
    return () => clearTimeout(timer);
  }, [state.saveFailed]);

  // --- Layout ---------------------------------------------------------------

  const sideMargin = Spacing.md;
  const topBarBottom = insets.top + TOP_BAR_HEIGHT;
  const trayCardWidth = width * 0.19;
  const trayCardHeight = (trayCardWidth * geo.cardHeight) / geo.cardWidth;
  const trayTop = topBarBottom + Spacing.sm + NUMBER_HEIGHT;
  const trayY = trayTop + trayCardHeight / 2;

  const bottomInset = Math.max(insets.bottom, Spacing.md);
  const spread = revealing
    ? computeSpread(
        tray.length,
        {
          x: sideMargin + insets.left,
          y: topBarBottom,
          width: width - sideMargin * 2 - insets.left - insets.right,
          height: height - bottomInset - BOTTOM_BAR_HEIGHT - topBarBottom,
        },
        width,
      )
    : null;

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

  const handleReveal = () => {
    if (phase !== 'select' || tray.length === 0) return;
    const reading = createReading(tray.map((slot) => slots[slot]));
    // The reveal never waits on storage and never fails because of it.
    dispatch({ type: 'reveal' });
    addReading(reading).catch(() => dispatch({ type: 'saveFailed' }));
  };

  const openHistory = () => router.push('/history');

  // --- Render ---------------------------------------------------------------

  const cornerExitStyle = useAnimatedStyle(() => {
    const offset = exit.get() * geo.exitDistance;
    return { transform: [{ translateX: offset }, { translateY: offset }] };
  });

  const canReveal = !revealing && tray.length > 0;
  const emptySlots = [...tray, ...returning];
  const flying = [
    ...tray.map((slot, index) => ({ slot, index, inTray: true })),
    ...returning.map((slot) => ({ slot, index: -1, inTray: false })),
  ];

  return (
    <View style={styles.screen}>
      <Ring
        geo={geo}
        rotation={rotation}
        exit={exit}
        emptySlots={emptySlots}
        enabled={!revealing}
        onTap={handleRingTap}
      />

      <Animated.View
        style={[
          styles.revealWrap,
          { right: Spacing.lg + insets.right, bottom: bottomInset + Spacing.xs },
          cornerExitStyle,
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
        <Text
          style={[styles.counter, { top: trayTop + trayCardHeight + Spacing.sm + Spacing.xs }]}
          accessibilityLabel={`${tray.length} of ${MAX_CARDS} cards selected`}>
          {tray.length} / {MAX_CARDS}
        </Text>
      ) : null}

      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {flying.map(({ slot, index, inTray }) => {
          const drawn = slots[slot];
          const card = getCard(drawn.cardId);
          if (!card) return null;
          const center = spread?.centers[index];
          const target: SpreadTarget | null =
            spread && inTray && center ? { x: center.x, y: center.y, width: spread.cardWidth } : null;
          return (
            <FlyingCard
              key={`${state.round}-${slot}`}
              slot={slot}
              card={card}
              reversed={drawn.reversed}
              index={index}
              inTray={inTray}
              trayX={trayCenterX(
                Math.max(index, 0),
                tray.length,
                trayCardWidth,
                width,
                sideMargin + Math.max(insets.left, insets.right),
              )}
              trayY={trayY}
              trayCardWidth={trayCardWidth}
              spread={target}
              isLast={index === tray.length - 1}
              geo={geo}
              rotation={rotation}
              exit={exit}
              onPress={handleTrayPress}
              onReturned={handleReturned}
              onAllFlipped={handleAllFlipped}
            />
          );
        })}
      </View>

      <View
        style={[styles.topBar, { top: insets.top, left: sideMargin + insets.left, right: sideMargin + insets.right }]}
        pointerEvents="box-none">
        <TextButton label="History" onPress={openHistory} textStyle={styles.historyText} />
        {state.saveFailed ? (
          <Animated.Text entering={FadeIn.duration(200)} style={styles.saveError} accessibilityRole="alert">
            {"Couldn't save this reading."}
          </Animated.Text>
        ) : null}
      </View>

      {state.flipped ? (
        <Animated.View
          entering={FadeIn.duration(300)}
          style={[styles.bottomBar, { bottom: bottomInset }]}>
          <TextButton label="NEW DRAW" color={Colors.gold} onPress={() => dispatch({ type: 'newDraw' })} />
          <TextButton label="HISTORY" onPress={openHistory} />
        </Animated.View>
      ) : null}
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
    borderRadius: REVEAL_SIZE / 2,
    backgroundColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealDimmed: {
    opacity: 0.3,
  },
  revealPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.97 }],
  },
  revealText: {
    ...ButtonText,
    color: Colors.ink,
    fontSize: 12,
    letterSpacing: 2,
    // Letter spacing trails each glyph; nudge so the word looks centred.
    paddingLeft: 2,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: BOTTOM_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg * 2,
  },
});
