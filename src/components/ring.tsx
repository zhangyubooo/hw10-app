import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CardBack } from '@/components/card-art';
import {
  SLOT_COUNT,
  SLOT_STEP,
  seamIndex,
  slotStackOrder,
  type RingGeometry,
} from '@/utils/ring-geometry';

const SLOTS = Array.from({ length: SLOT_COUNT }, (_, slot) => slot);
const RAD_TO_DEG = 180 / Math.PI;

type RingCardProps = { slot: number; visible: boolean; order: number; geo: RingGeometry };

/** One face-down card, fixed in the ring's own frame. Its slot never moves. */
const RingCard = memo(function RingCard({ slot, visible, order, geo }: RingCardProps) {
  const angle = slot * SLOT_STEP;
  const rad = angle / RAD_TO_DEG;
  return (
    <View
      style={[
        styles.card,
        {
          left: geo.radius + geo.mid * Math.cos(rad) - geo.cardWidth / 2,
          top: geo.radius + geo.mid * Math.sin(rad) - geo.cardHeight / 2,
          width: geo.cardWidth,
          height: geo.cardHeight,
          // Long axis along the radius, top of the card facing outward.
          transform: [{ rotate: `${angle + 90}deg` }],
          opacity: visible ? 1 : 0,
          zIndex: order,
        },
      ]}>
      <CardBack width={geo.cardWidth} height={geo.cardHeight} />
    </View>
  );
});

type RingProps = {
  geo: RingGeometry;
  /** Ring rotation in degrees. Unbounded: the ring has no end. */
  rotation: SharedValue<number>;
  /** 0 = in place, 1 = off screen toward the corner. */
  exit: SharedValue<number>;
  /** Slots whose card has been pulled; they stay as empty gaps. */
  emptySlots: readonly number[];
  enabled: boolean;
  /** A tap (not a drag) at a screen point, with the rotation at that moment. */
  onTap: (x: number, y: number, rotation: number) => void;
};

/**
 * The ring of 78 face-down cards centred on the bottom-right corner.
 *
 * All cards live in one container, so turning the ring animates a single
 * transform on the UI thread no matter how many cards there are.
 */
export const Ring = memo(function Ring({ geo, rotation, exit, emptySlots, enabled, onTap }: RingProps) {
  const lastAngle = useSharedValue(0);
  const spinning = useSharedValue(false);
  const stoppedSpin = useSharedValue(false);
  const { cx, cy } = geo;

  // Where the break in the stacking order currently is (see ring-geometry).
  // It only changes when a card crosses the off-screen seam, and then only
  // that one card is re-stacked, so this never runs per frame. The seam is
  // more than a third of a turn from the visible arc, so the update landing a
  // few frames late during a fast spin still happens out of sight.
  const [seam, setSeam] = useState(() => seamIndex(0));
  useAnimatedReaction(
    () => seamIndex(rotation.get()),
    (current, previous) => {
      if (current !== previous) scheduleOnRN(setSeam, current);
    },
  );

  const pan = usePanGesture({
    enabled,
    minDistance: 6,
    maxPointers: 1,
    onBegin: (e) => {
      'worklet';
      // A finger landing on a spinning ring catches it.
      stoppedSpin.set(spinning.get());
      cancelAnimation(rotation);
      spinning.set(false);
      lastAngle.set(Math.atan2(e.absoluteY - cy, e.absoluteX - cx));
    },
    onUpdate: (e) => {
      'worklet';
      const angle = Math.atan2(e.absoluteY - cy, e.absoluteX - cx);
      let delta = angle - lastAngle.get();
      if (delta > Math.PI) delta -= 2 * Math.PI;
      else if (delta < -Math.PI) delta += 2 * Math.PI;
      lastAngle.set(angle);
      rotation.set(rotation.get() + delta * RAD_TO_DEG);
    },
    onDeactivate: (e) => {
      'worklet';
      if (e.canceled) return;
      const rx = e.absoluteX - cx;
      const ry = e.absoluteY - cy;
      const distanceSq = rx * rx + ry * ry;
      if (distanceSq < 1) return;
      // Angular velocity of the finger around the corner, in degrees per second.
      const velocity = ((rx * e.velocityY - ry * e.velocityX) / distanceSq) * RAD_TO_DEG;
      if (Math.abs(velocity) < 8) return;
      spinning.set(true);
      rotation.set(
        withDecay({ velocity, deceleration: 0.998 }, () => {
          'worklet';
          spinning.set(false);
        }),
      );
    },
  });

  const tap = useTapGesture({
    enabled,
    maxDistance: 10,
    onActivate: (e) => {
      'worklet';
      // A touch that only stopped the spin is not a pick.
      if (stoppedSpin.get()) return;
      scheduleOnRN(onTap, e.absoluteX, e.absoluteY, rotation.get());
    },
  });

  // Whichever recognises first wins, so a drag that starts on a card turns the
  // ring and never selects that card.
  const gesture = useCompetingGestures(pan, tap);

  const exitStyle = useAnimatedStyle(() => {
    const offset = exit.get() * geo.exitDistance;
    return { transform: [{ translateX: offset }, { translateY: offset }] };
  });

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          styles.quadrant,
          { left: cx - geo.radius, top: cy - geo.radius, width: geo.radius, height: geo.radius },
          exitStyle,
        ]}>
        <Animated.View
          style={[styles.wheel, { width: geo.radius * 2, height: geo.radius * 2 }, spinStyle]}>
          {SLOTS.map((slot) => (
            <RingCard
              key={slot}
              slot={slot}
              geo={geo}
              order={slotStackOrder(slot, seam)}
              visible={!emptySlots.includes(slot)}
            />
          ))}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  // The on-screen quarter of the ring; it receives the drags and taps.
  quadrant: {
    position: 'absolute',
  },
  // The full circle. Its centre sits on the quadrant's bottom-right corner,
  // which is the corner of the screen.
  wheel: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  card: {
    position: 'absolute',
  },
});
