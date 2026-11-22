import { memo, useEffect, useState, type ReactNode } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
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
import { OrderNumberText } from '@/constants/theme';
import type { Card } from '@/data/deck';
import { hapticMedium } from '@/utils/haptics';
import type { CardSize, NumberMetrics } from '@/utils/layout';
import { SLOT_STEP, type RingGeometry } from '@/utils/ring-geometry';

const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const FLIGHT_MS = 380;
const SPREAD_MS = 550;
/** Pause between the cards settling into the spread and the first flip. */
const FLIP_START_MS = SPREAD_MS + 80;
const FLIP_STAGGER_MS = 150;
const FLIP_MS = 420;
const LEAVE_MS = 420;
/** How far a leaving card travels toward the bottom-right corner while it fades. */
const LEAVE_TRAVEL = 0.4;

const PIXEL = PixelRatio.get();

function snap(value: number): number {
  'worklet';
  return Math.round(value * PIXEL) / PIXEL;
}

/** Linear blend that returns exactly `from` at 0 and exactly `to` at 1. */
function mix(from: number, to: number, t: number): number {
  'worklet';
  return from * (1 - t) + to * t;
}

/**
 * Which rasterised copy of the card to show at an on-screen width: the
 * smallest one that is at least that wide, so a bitmap is never enlarged, and
 * at rest the copy drawn at exactly that size is shown 1:1. Unused sizes are 0.
 */
function sharpestWidth(shown: number, a: number, b: number, c: number): number {
  'worklet';
  let best = 0;
  if (a >= shown - 0.01) best = a;
  if (b >= shown - 0.01 && (best === 0 || b < best)) best = b;
  if (c >= shown - 0.01 && (best === 0 || c < best)) best = c;
  return best === 0 ? Math.max(a, b, c) : best;
}

type Pose = {
  /** Card centre. */
  x: number;
  y: number;
  /** On-screen card size. */
  width: number;
  height: number;
  rotate: number;
  opacity: number;
  numberSize: number;
  numberHeight: number;
  numberOpacity: number;
};

export type SpreadTarget = {
  /** Card centre in the spread. */
  x: number;
  y: number;
  width: number;
  height: number;
  numberSize: number;
  numberHeight: number;
};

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
  trayCard: CardSize;
  trayNumber: NumberMetrics;
  /** Set once REVEAL is tapped: where this card sits in the spread. */
  spread: SpreadTarget | null;
  /** True for the last card of the spread; it reports when the group is done. */
  isLast: boolean;
  /** True once NEW DRAW is tapped: the revealed card fades away toward the corner. */
  leaving: boolean;
  geo: RingGeometry;
  rotation: SharedValue<number>;
  exit: SharedValue<number>;
  onPress: (slot: number) => void;
  onReturned: (slot: number) => void;
  onAllFlipped: () => void;
  onAllLeft: () => void;
};

/**
 * A card that has left the ring. One component carries it through its whole
 * life so it can never be duplicated or dropped between states:
 *
 *   ring slot ⇄ tray (flight) → spread (reveal) → face-up (flip) → gone (new draw)
 *
 * Its position is always derived on the UI thread from the ring's live
 * rotation, so a card flying home lands in its own slot wherever the ring has
 * been turned to, and any animation can be interrupted mid-flight.
 *
 * Sharpness: an SVG is rasterised once, at its laid-out size, and a transform
 * only resamples that bitmap. So the card is never one scaled bitmap. It holds
 * one copy of the back for each size it rests at (ring, tray, spread), shows
 * whichever is at least as large as the card currently is, and its centre is
 * snapped to whole pixels. At rest that copy is shown 1:1 on the pixel grid.
 */
export const FlyingCard = memo(function FlyingCard({
  slot,
  card,
  reversed,
  index,
  inTray,
  trayX,
  trayY,
  trayCard,
  trayNumber,
  spread,
  isLast,
  leaving,
  geo,
  rotation,
  exit,
  onPress,
  onReturned,
  onAllFlipped,
  onAllLeft,
}: FlyingCardProps) {
  /** 0 = in its ring slot, 1 = in the tray. */
  const flight = useSharedValue(0);
  const trayCenterX = useSharedValue(trayX);
  /** 0 = in the tray, 1 = in the spread. */
  const toSpread = useSharedValue(0);
  /** 0 = face-down, 1 = face-up. */
  const flip = useSharedValue(0);
  /** 0 = in the spread, 1 = faded out toward the corner. */
  const away = useSharedValue(0);

  // The last tray number this card had, so that it fades out with the card on
  // the way home instead of disappearing the moment the card is tapped.
  const [number, setNumber] = useState(index + 1);
  if (index >= 0 && number !== index + 1) setNumber(index + 1);

  const revealing = spread !== null;
  const spreadX = spread?.x ?? 0;
  const spreadY = spread?.y ?? 0;
  const spreadWidth = spread?.width ?? trayCard.width;
  const spreadHeight = spread?.height ?? trayCard.height;
  const spreadNumberSize = spread?.numberSize ?? trayNumber.size;
  const spreadNumberHeight = spread?.numberHeight ?? trayNumber.height;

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

  // Close the gap when the tray changes. A card on its way home keeps the
  // tray position it left from, so it flies straight to its slot.
  useEffect(() => {
    if (!inTray) return;
    trayCenterX.set(withTiming(trayX, { duration: 260, easing: EASE_OUT }));
  }, [inTray, trayCenterX, trayX]);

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

  // New draw: fade out toward the corner while the ring slides back in.
  useEffect(() => {
    if (!leaving) return;
    away.set(
      withTiming(1, { duration: LEAVE_MS, easing: EASE_IN_OUT }, () => {
        'worklet';
        if (isLast) scheduleOnRN(onAllLeft);
      }),
    );
  }, [away, isLast, leaving, onAllLeft]);

  // One medium haptic per card, on the frame its flip starts.
  useAnimatedReaction(
    () => flip.get() > 0,
    (started, previous) => {
      if (started && previous === false) scheduleOnRN(hapticMedium);
    },
  );

  const pose = useDerivedValue<Pose>(() => {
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
    const a = away.get();
    const x = mix(mix(ringX, trayCenterX.get(), f), spreadX, s);
    const y = mix(mix(ringY, trayY, f), spreadY, s);
    return {
      x: x + (geo.cx - x) * LEAVE_TRAVEL * a,
      y: y + (geo.cy - y) * LEAVE_TRAVEL * a,
      width: mix(mix(geo.cardWidth, trayCard.width, f), spreadWidth, s),
      height: mix(mix(geo.cardHeight, trayCard.height, f), spreadHeight, s),
      rotate: ringRotate * (1 - f),
      opacity: 1 - a,
      numberSize: mix(trayNumber.size, spreadNumberSize, s),
      numberHeight: mix(trayNumber.height, spreadNumberHeight, s),
      numberOpacity: Math.min(1, Math.max(0, f)) * (1 - a),
    };
  });

  // The box is the tray card: the size at which the card can be tapped. Card
  // sizes are an even number of pixels, so with the centre on a whole pixel
  // every copy centred in the box has its edges on the pixel grid.
  const cardStyle = useAnimatedStyle(() => {
    const { x, y, rotate, opacity } = pose.get();
    return {
      opacity,
      transform: [
        { translateX: snap(x) - trayCard.width / 2 },
        { translateY: snap(y) - trayCard.height / 2 },
        { rotate: `${rotate}deg` },
      ],
    };
  });

  const stacking = inTray ? index + 1 : 0;
  const canPress = inTray && !revealing;
  const layer = {
    pose,
    flip,
    box: trayCard,
    ringWidth: geo.cardWidth,
    trayWidth: trayCard.width,
    spreadWidth: spread ? spread.width : 0,
    // Deep enough that even a single large card flips without much distortion.
    perspective: Math.max(700, spreadWidth * 5),
  };

  return (
    <>
      <Animated.View
        pointerEvents={canPress ? 'auto' : 'none'}
        style={[
          styles.card,
          { width: trayCard.width, height: trayCard.height, zIndex: stacking },
          cardStyle,
        ]}>
        <CardLayer {...layer} width={geo.cardWidth} height={geo.cardHeight}>
          <CardBack width={geo.cardWidth} height={geo.cardHeight} />
        </CardLayer>
        <CardLayer {...layer} width={trayCard.width} height={trayCard.height}>
          <CardBack width={trayCard.width} height={trayCard.height} />
        </CardLayer>

        {spread ? (
          <>
            <CardLayer {...layer} width={spread.width} height={spread.height}>
              <CardBack width={spread.width} height={spread.height} />
            </CardLayer>
            <CardLayer {...layer} face width={spread.width} height={spread.height}>
              {/* Reversed: the entire face, index and name included, turned 180°. */}
              <View
                accessible
                accessibilityLabel={`${card.name}${reversed ? ', reversed' : ''}`}
                style={reversed ? styles.reversed : undefined}>
                <CardFace card={card} width={spread.width} height={spread.height} />
              </View>
            </CardLayer>
          </>
        ) : null}

        <Pressable
          style={StyleSheet.absoluteFill}
          disabled={!canPress}
          onPress={() => onPress(slot)}
          accessible={canPress}
          accessibilityRole="button"
          accessibilityLabel={`Card ${number}, return to the ring`}
        />
      </Animated.View>

      {/* The order number rides above the card but never rotates or flips. It
          is drawn once at its tray size and once at its spread size, and the
          two cross-fade on the way, so it is sharp at both ends. */}
      <OrderNumber pose={pose} toSpread={toSpread} metrics={trayNumber} stacking={stacking}>
        {number}
      </OrderNumber>
      {spread ? (
        <OrderNumber
          pose={pose}
          toSpread={toSpread}
          metrics={{ size: spread.numberSize, height: spread.numberHeight }}
          stacking={stacking}
          forSpread>
          {number}
        </OrderNumber>
      ) : null}
    </>
  );
});

type CardLayerProps = {
  pose: SharedValue<Pose>;
  flip: SharedValue<number>;
  /** The size this copy is rasterised at. */
  width: number;
  height: number;
  /** The parent box this copy is centred in. */
  box: CardSize;
  /** The sizes of the back copies that exist (0 = none); see `sharpestWidth`. */
  ringWidth: number;
  trayWidth: number;
  spreadWidth: number;
  perspective: number;
  /** The face-up side. Otherwise this is a copy of the back. */
  face?: boolean;
  children: ReactNode;
};

/** One rasterised copy of one side of the card, scaled down to the card's current size. */
function CardLayer({
  pose,
  flip,
  width,
  height,
  box,
  ringWidth,
  trayWidth,
  spreadWidth,
  perspective,
  face = false,
  children,
}: CardLayerProps) {
  const style = useAnimatedStyle(() => {
    const shown = pose.get().width;
    const f = flip.get();
    const turn = face ? f * 180 - 180 : f * 180;
    const facingViewer = face ? f >= 0.5 : f < 0.5;
    const sharpest =
      face || sharpestWidth(shown, ringWidth, trayWidth, spreadWidth) === width;
    // Perspective enlarges the edge that swings toward the viewer. Pull the
    // card back by the same amount so no part of it is drawn larger than its
    // bitmap during the flip.
    const near = (shown / 2) * Math.abs(Math.sin((turn * Math.PI) / 180));
    return {
      opacity: facingViewer && sharpest ? 1 : 0,
      transform: [
        { perspective },
        { rotateY: `${turn}deg` },
        { scale: (shown / width) * (perspective / (perspective + near)) },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.layer,
        { width, height, left: (box.width - width) / 2, top: (box.height - height) / 2 },
        style,
      ]}>
      {children}
    </Animated.View>
  );
}

type OrderNumberProps = {
  pose: SharedValue<Pose>;
  toSpread: SharedValue<number>;
  /** The size this copy of the number is drawn at. */
  metrics: NumberMetrics;
  stacking: number;
  /** The copy shown in the spread. Otherwise the copy shown in the tray. */
  forSpread?: boolean;
  children: number;
};

function OrderNumber({ pose, toSpread, metrics, stacking, forSpread = false, children }: OrderNumberProps) {
  // Even whole numbers, so the box centres on the pixel grid.
  const boxWidth = metrics.height * 2;
  const style = useAnimatedStyle(() => {
    const { x, y, height, numberSize, numberHeight, numberOpacity } = pose.get();
    const s = toSpread.get();
    // Centred in the row reserved directly above the card.
    const centerY = snap(y) - height / 2 - numberHeight / 2;
    return {
      opacity: numberOpacity * (forSpread ? s : 1 - s),
      transform: [
        { translateX: snap(x) - boxWidth / 2 },
        { translateY: centerY - metrics.height / 2 },
        { scale: numberSize / metrics.size },
      ],
    };
  });

  return (
    <Animated.Text
      pointerEvents="none"
      allowFontScaling={false}
      style={[
        styles.number,
        {
          width: boxWidth,
          height: metrics.height,
          lineHeight: metrics.height,
          fontSize: metrics.size,
          zIndex: stacking,
        },
        style,
      ]}>
      {children}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  layer: {
    position: 'absolute',
  },
  reversed: {
    transform: [{ rotate: '180deg' }],
  },
  number: {
    ...OrderNumberText,
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
