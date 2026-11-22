import { CARD_ASPECT } from '@/constants/theme';
import { DECK } from '@/data/deck';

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
  const cardHeight = screenWidth * 0.38;
  return {
    cx: screenWidth,
    cy: screenHeight,
    radius,
    inner: radius - cardHeight,
    mid: radius - cardHeight / 2,
    cardWidth: cardHeight * CARD_ASPECT,
    cardHeight,
    exitDistance: radius * 1.15,
  };
}

/**
 * The slot whose card is on top at screen point (x, y), given the ring's
 * rotation in degrees, or null if the point is not on a card that is still in
 * the ring. Cards overlap and are stacked in slot order, so of all cards under
 * the point the one with the highest slot number is the visible one.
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

  let top: number | null = null;
  for (let k = nearest - 8; k <= nearest + 8; k++) {
    const slot = ((k % SLOT_COUNT) + SLOT_COUNT) % SLOT_COUNT;
    if (!isPresent(slot)) continue;
    const offset = ((local - k * SLOT_STEP) * Math.PI) / 180;
    const along = distance * Math.cos(offset);
    const across = distance * Math.sin(offset);
    const inside =
      Math.abs(across) <= geo.cardWidth / 2 && along >= geo.inner && along <= geo.radius;
    if (inside && (top === null || slot > top)) top = slot;
  }
  return top;
}
