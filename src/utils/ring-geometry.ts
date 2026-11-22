import { CARD_ASPECT } from '@/constants/theme';
import { DECK } from '@/data/deck';
import { cardSize } from '@/utils/layout';

export const SLOT_COUNT = DECK.length;

/** Degrees between neighbouring slots. */
export const SLOT_STEP = 360 / SLOT_COUNT;

export type RingGeometry = {
  /** Ring centre: the bottom-right corner of the screen. */
  cx: number;
  cy: number;
  /** Outer radius, where the tops of the cards are. */
  radius: number;
  /** Inner radius, where the bottoms of the cards are; inside it is the empty hub. */
  inner: number;
  /** Radius of the card centres. */
  mid: number;
  cardWidth: number;
  cardHeight: number;
  /** How far the ring travels toward the corner to leave the screen. */
  exitDistance: number;
};

export function ringGeometry(screenWidth: number, screenHeight: number): RingGeometry {
  const radius = screenWidth * 0.9;
  // Whole pixels, so the card backs are rasterised at exactly the size shown.
  const { width: cardWidth, height: cardHeight } = cardSize(screenWidth * 0.38 * CARD_ASPECT);
  return {
    cx: screenWidth,
    cy: screenHeight,
    radius,
    inner: radius - cardHeight,
    mid: radius - cardHeight / 2,
    cardWidth,
    cardHeight,
    exitDistance: radius * 1.15,
  };
}

/**
 * Stacking order.
 *
 * Every card overlaps the one before it (the next slot clockwise is on top).
 * Around a closed ring that order has to break somewhere: at one place a card
 * ends up on top of both its neighbours. That seam is pinned to a fixed screen
 * direction pointing away from the screen, opposite the visible arc (which
 * spans 180°–270°), so it never rotates into view. A card that crosses the seam
 * drops from the top of the stack to the bottom, or the reverse, out of sight.
 */
const SEAM_ANGLE = 45;

/**
 * How many slots have passed the seam at this rotation (in degrees). It changes
 * by one each time a card crosses the seam.
 */
export function seamIndex(rotation: number): number {
  'worklet';
  return Math.floor((rotation - SEAM_ANGLE) / SLOT_STEP);
}

/**
 * z-order of a slot's card for a given `seamIndex`. It rises with the card's
 * angle clockwise from the seam, and when the seam index changes by one only
 * the card that crossed the seam gets a new value.
 */
export function slotStackOrder(slot: number, seam: number): number {
  const fromSeam = (((seam + slot) % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT;
  return fromSeam - seam;
}

/**
 * The slot whose card is on top at screen point (x, y), given the ring's
 * rotation in degrees, or null if the point is not on a card that is still in
 * the ring. Cards overlap, each on top of the one before it, and the seam in
 * that order is never on screen, so of all cards under an on-screen point the
 * one furthest clockwise is the visible one.
 */
export function slotAtPoint(
  x: number,
  y: number,
  rotation: number,
  geo: RingGeometry,
  isPresent: (slot: number) => boolean,
): number | null {
  const dx = x - geo.cx;
  const dy = y - geo.cy;
  const distance = Math.hypot(dx, dy);
  if (distance < geo.inner || distance > geo.radius) return null;

  // Angle of the point in the ring's own (rotating) frame, 0–360°.
  const pointAngle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const local = (((pointAngle - rotation) % 360) + 360) % 360;
  const nearest = Math.round(local / SLOT_STEP);

  // `k` walks clockwise through the neighbouring slots without wrapping, so
  // the last hit is the furthest clockwise: the card on top.
  let top: number | null = null;
  for (let k = nearest - 8; k <= nearest + 8; k++) {
    const slot = ((k % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT;
    if (!isPresent(slot)) continue;
    const offset = ((local - k * SLOT_STEP) * Math.PI) / 180;
    const along = distance * Math.cos(offset);
    const across = distance * Math.sin(offset);
    const inside =
      Math.abs(across) <= geo.cardWidth / 2 && along >= geo.inner && along <= geo.radius;
    if (inside) top = slot;
  }
  return top;
}
