import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CardBack, CardFace } from '@/components/card-art';
import { Colors } from '@/constants/theme';
import type { Card } from '@/data/deck';
import { hapticMedium } from '@/utils/haptics';
import { NUMBER_HEIGHT } from '@/utils/layout';
import { SLOT_STEP, type RingGeometry } from '@/utils/ring-geometry';

const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const FLIGHT_MS = 380;
const SPREAD_MS = 550;
/** Pause between the cards settling into the spread and the first flip. */
const FLIP_START_MS = SPREAD_MS + 80;
const FLIP_STAGGER_MS = 150;
const FLIP_MS = 420;

const NUMBER_WIDTH = 36;
/** The back is rasterised larger than shown so it stays sharp when the spread enlarges it. */
const BACK_OVERSAMPLE = 2;

export type SpreadTarget = { x: number; y: number; width: number };

type FlyingCardProps = {
  slot: number;
  card: Card;
  reversed: boolean;
  /** Position in the tray (0-based), or -1 while flying back to the ring. */
  index: number;
  inTray: boolean;
  /** Centre of this card's tray position. */
  trayX: number;
  trayY: number;
  trayCardWidth: number;
  /** Set once REVEAL is tapped: where this card sits in the spread. */
  spread: SpreadTarget | null;
  /** True for the last card of the spread; it reports when the flips are done. */
  isLast: boolean;
  geo: RingGeometry;
  rotation: SharedValue<number>;
  exit: SharedValue<number>;
  onPress: (slot: number) => void;
  onReturned: (slot: number) => void;
  onAllFlipped: () => void;
};

/**
 * A card that has left the ring. One component carries it through its whole
 * life so it can never be duplicated or dropped between states:
 *
 *   ring slot ⇄ tray (flight) → spread (reveal) → face-up (flip)
 *
 * Its position is always derived on the UI thread from the ring's live
 * rotation, so a card flying home lands in its own slot wherever the ring has
 * been turned to, and any animation can be interrupted mid-flight.
 */
export const FlyingCard = memo(function FlyingCard({
  slot,
  card,
  reversed,
  index,
  inTray,
  trayX,
  trayY,
  trayCardWidth,
  spread,
  isLast,
  geo,
  rotation,
  exit,
  onPress,
  onReturned,
  onAllFlipped,
}: FlyingCardProps) {
  /** 0 = in its ring slot, 1 = in the tray. */
  const flight = useSharedValue(0);
  const trayCenterX = useSharedValue(trayX);
  /** 0 = in the tray, 1 = in the spread. */
  const toSpread = useSharedValue(0);
  /** 0 = face-down, 1 = face-up. */
  const flip = useSharedValue(0);

  const revealing = spread !== null;
  const trayScale = trayCardWidth / geo.cardWidth;
  const spreadX = spread?.x ?? 0;
  const spreadY = spread?.y ?? 0;
  const spreadScale = spread ? spread.width / geo.cardWidth : trayScale;

  // Out to the tray, or back home. Starting from the current value makes a
  // card tapped again mid-flight simply turn around.
  useEffect(() => {
    flight.set(
      withTiming(inTray ? 1 : 0, { duration: FLIGHT_MS, easing: EASE_IN_OUT }, (finished) => {
        'worklet';
        if (finished && !inTray) scheduleOnRN(onReturned, slot);
      }),
    );
  }, [flight, inTray, onReturned, slot]);

  // Close the gap when the tray changes.
  useEffect(() => {
    trayCenterX.set(withTiming(trayX, { duration: 260, easing: EASE_OUT }));
  }, [trayCenterX, trayX]);

  // Reveal: move into the spread, then flip in selection order.
  useEffect(() => {
    if (!revealing || !inTray) return;
    toSpread.set(withTiming(1, { duration: SPREAD_MS, easing: EASE_IN_OUT }));
    flip.set(
      withDelay(
        FLIP_START_MS + index * FLIP_STAGGER_MS,
        withTiming(1, { duration: FLIP_MS, easing: Easing.inOut(Easing.cubic) }, () => {
          'worklet';
          if (isLast) scheduleOnRN(onAllFlipped);
        }),
      ),
    );
  }, [flip, inTray, index, isLast, onAllFlipped, revealing, toSpread]);

  // One medium haptic per card, on the frame its flip starts.
  useAnimatedReaction(
    () => flip.get() > 0,
    (started, previous) => {
      if (started && previous === false) scheduleOnRN(hapticMedium);
    },
  );

  const pose = useDerivedValue(() => {
    // Where this card's slot is right now.
    const angle = rotation.get() + slot * SLOT_STEP;
    const rad = (angle * Math.PI) / 180;
    const offset = exit.get() * geo.exitDistance;
    const ringX = geo.cx + offset + geo.mid * Math.cos(rad);
    const ringY = geo.cy + offset + geo.mid * Math.sin(rad);
    let ringRotate = (angle + 90) % 360;
    if (ringRotate > 180) ringRotate -= 360;
    else if (ringRotate <= -180) ringRotate += 360;

    const f = flight.get();
    const s = toSpread.get();
    const x = ringX + (trayCenterX.get() - ringX) * f;
    const y = ringY + (trayY - ringY) * f;
    const scale = 1 + (trayScale - 1) * f;
    return {
      x: x + (spreadX - x) * s,
      y: y + (spreadY - y) * s,
      scale: scale + (spreadScale - scale) * s,
      rotate: ringRotate * (1 - f),
      label: Math.min(1, Math.max(0, f)),
    };
  });

  const cardStyle = useAnimatedStyle(() => {
    const { x, y, scale, rotate } = pose.get();
    return {
      transform: [
        { translateX: x - geo.cardWidth / 2 },
        { translateY: y - geo.cardHeight / 2 },
        { rotate: `${rotate}deg` },
        { scale },
      ],
    };
  });

  // The order number rides above the card but never rotates, scales or flips.
  const numberStyle = useAnimatedStyle(() => {
    const { x, y, scale, label } = pose.get();
    return {
      opacity: label,
      transform: [
        { translateX: x - NUMBER_WIDTH / 2 },
        { translateY: y - (geo.cardHeight * scale) / 2 - NUMBER_HEIGHT },
      ],
    };
  });

  const backStyle = useAnimatedStyle(() => {
    const f = flip.get();
    return {
      opacity: f < 0.5 ? 1 : 0,
      transform: [{ perspective: 700 }, { rotateY: `${f * 180}deg` }, { scale: 1 / BACK_OVERSAMPLE }],
    };
  });

  const faceWidth = spread?.width ?? geo.cardWidth;
  const faceHeight = (faceWidth * geo.cardHeight) / geo.cardWidth;
  const frontStyle = useAnimatedStyle(() => {
    const f = flip.get();
    return {
      opacity: f >= 0.5 ? 1 : 0,
      transform: [
        { perspective: 700 },
        { rotateY: `${f * 180 - 180}deg` },
        { scale: geo.cardWidth / faceWidth },
      ],
    };
  });

  const stacking = inTray ? index + 1 : 0;
  const canPress = inTray && !revealing;
  const backWidth = geo.cardWidth * BACK_OVERSAMPLE;
  const backHeight = geo.cardHeight * BACK_OVERSAMPLE;

  return (
    <>
      <Animated.View
        pointerEvents={canPress ? 'auto' : 'none'}
        style={[
          styles.card,
          { width: geo.cardWidth, height: geo.cardHeight, zIndex: stacking },
          cardStyle,
        ]}>
        <Animated.View
          style={[
            styles.side,
            {
              width: backWidth,
              height: backHeight,
              left: (geo.cardWidth - backWidth) / 2,
              top: (geo.cardHeight - backHeight) / 2,
            },
            backStyle,
          ]}>
          <CardBack width={backWidth} />
        </Animated.View>

        {revealing && inTray ? (
          // Drawn at its final on-screen size and scaled to fit, so the face is
          // pixel-sharp once the card has settled in the spread.
          <Animated.View
            style={[
              styles.side,
              {
                width: faceWidth,
                height: faceHeight,
                left: (geo.cardWidth - faceWidth) / 2,
                top: (geo.cardHeight - faceHeight) / 2,
              },
              frontStyle,
            ]}>
            {/* Reversed: the entire face, index and name included, turned 180°. */}
            <View style={reversed ? styles.reversed : undefined}>
              <CardFace card={card} width={faceWidth} />
            </View>
          </Animated.View>
        ) : null}

        <Pressable
          style={StyleSheet.absoluteFill}
          disabled={!canPress}
          onPress={() => onPress(slot)}
          accessibilityRole="button"
          accessibilityLabel={`Card ${index + 1}, return to the ring`}
        />
      </Animated.View>

      <Animated.Text
        pointerEvents="none"
        allowFontScaling={false}
        style={[styles.number, { zIndex: stacking }, numberStyle]}>
        {index >= 0 ? index + 1 : ''}
      </Animated.Text>
    </>
  );
});

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  side: {
    position: 'absolute',
  },
  reversed: {
    transform: [{ rotate: '180deg' }],
  },
  number: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: NUMBER_WIDTH,
    height: NUMBER_HEIGHT,
    lineHeight: NUMBER_HEIGHT - 2,
    textAlign: 'center',
    color: Colors.gold,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
