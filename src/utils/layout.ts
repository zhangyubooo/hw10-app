import { CARD_ASPECT } from '@/constants/theme';

export type Area = { x: number; y: number; width: number; height: number };

/** Height reserved above every spread and tray card for its order number. */
export const NUMBER_HEIGHT = 20;

const SPREAD_GAP = 10;

/** Columns per the spec's spread table. */
export function spreadColumns(count: number): number {
  if (count <= 3) return Math.max(1, count);
  if (count === 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

export type Spread = {
  cardWidth: number;
  cardHeight: number;
  /** Centre of each card, in selection order. */
  centers: { x: number; y: number }[];
};

/**
 * Lays `count` cards out in rows inside `area`, left to right, top to bottom,
 * with an incomplete last row centred. Every card is the largest 7:12 size at
 * which the whole grid, its gaps and the order numbers fit. A single card is
 * capped at 70% of the screen width.
 */
export function computeSpread(count: number, area: Area, screenWidth: number): Spread {
  if (count < 1 || area.width <= 0 || area.height <= 0) {
    return { cardWidth: 0, cardHeight: 0, centers: [] };
  }
  const cols = spreadColumns(count);
  const rows = Math.ceil(count / cols);

  const widthLimit = (area.width - (cols - 1) * SPREAD_GAP) / cols;
  const heightLimit = (area.height - rows * NUMBER_HEIGHT - (rows - 1) * SPREAD_GAP) / rows;
  let cardWidth = Math.min(widthLimit, heightLimit * CARD_ASPECT);
  if (count === 1) cardWidth = Math.min(cardWidth, screenWidth * 0.7);
  cardWidth = Math.max(0, Math.floor(cardWidth));
  const cardHeight = cardWidth / CARD_ASPECT;

  const rowHeight = NUMBER_HEIGHT + cardHeight;
  const gridHeight = rows * rowHeight + (rows - 1) * SPREAD_GAP;
  const top = area.y + (area.height - gridHeight) / 2;

  const centers: Spread['centers'] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const inRow = row === rows - 1 ? count - row * cols : cols;
    const rowWidth = inRow * cardWidth + (inRow - 1) * SPREAD_GAP;
    const left = area.x + (area.width - rowWidth) / 2;
    centers.push({
      x: left + col * (cardWidth + SPREAD_GAP) + cardWidth / 2,
      y: top + row * (rowHeight + SPREAD_GAP) + NUMBER_HEIGHT + cardHeight / 2,
    });
  }
  return { cardWidth, cardHeight, centers };
}

const TRAY_GAP = 8;

/**
 * Horizontal centre of tray card `index` out of `count`. Cards sit side by
 * side while they fit; once the row would be wider than `available` they
 * overlap evenly so the row always fits.
 */
export function trayCenterX(
  index: number,
  count: number,
  cardWidth: number,
  screenWidth: number,
  margin: number,
): number {
  if (count <= 1) return screenWidth / 2;
  const available = screenWidth - margin * 2;
  const step = Math.min(cardWidth + TRAY_GAP, (available - cardWidth) / (count - 1));
  const rowWidth = cardWidth + (count - 1) * step;
  return (screenWidth - rowWidth) / 2 + cardWidth / 2 + index * step;
}
