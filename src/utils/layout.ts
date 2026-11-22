import { PixelRatio } from 'react-native';

import { CARD_ASPECT } from '@/constants/theme';

export type Area = { x: number; y: number; width: number; height: number };

const PIXEL = PixelRatio.get();

/** Rounds a length or position in points to a whole number of device pixels. */
export function snapToPixel(value: number): number {
  return Math.round(value * PIXEL) / PIXEL;
}

function evenPixelsDown(value: number): number {
  return Math.max(0, (Math.floor((value * PIXEL) / 2 + 1e-6) * 2) / PIXEL);
}

export type CardSize = { width: number; height: number };

/**
 * The largest 7:12 card no wider than `maxWidth` whose width and height are
 * both an even number of device pixels. A card's SVG is rasterised once at its
 * laid-out size, so every size a card is shown at goes through here: with even
 * pixel dimensions, a card centred on a whole pixel has all four edges on the
 * pixel grid and its bitmap is shown 1:1.
 */
export function cardSize(maxWidth: number): CardSize {
  const width = evenPixelsDown(maxWidth);
  return { width, height: evenPixelsDown(width / CARD_ASPECT) };
}

export type NumberMetrics = {
  /** Font size of the order number. */
  size: number;
  /** Height of the row reserved above the card for it. */
  height: number;
};

const NUMBER_SCALE = 0.16;
const NUMBER_ROW_SCALE = 1.5;

/**
 * The order number shown above a card of the given width, and the row height
 * reserved for it. Both follow the card size, so the number reads the same
 * next to one large card as next to twelve small ones. The height is an even
 * whole number so the row centres on the pixel grid.
 */
export function numberMetrics(cardWidth: number): NumberMetrics {
  const size = Math.round(Math.min(30, Math.max(11, cardWidth * NUMBER_SCALE)));
  return { size, height: Math.ceil((size * NUMBER_ROW_SCALE) / 2) * 2 };
}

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
  /** Font size of the order numbers. */
  numberSize: number;
  /** Height of the row reserved above each card for its order number. */
  numberHeight: number;
  /** Centre of each card, in selection order. */
  centers: { x: number; y: number }[];
};

/**
 * Lays `count` cards out in rows inside `area`, left to right, top to bottom,
 * with an incomplete last row centred. Every card is the largest 7:12 size at
 * which the whole grid, its gaps and the order numbers fit. A single card is
 * capped at 70% of the screen width. Sizes and positions are whole pixels.
 */
export function computeSpread(count: number, area: Area, screenWidth: number): Spread {
  if (count < 1 || area.width <= 0 || area.height <= 0) {
    return { cardWidth: 0, cardHeight: 0, numberSize: 0, numberHeight: 0, centers: [] };
  }
  const cols = spreadColumns(count);
  const rows = Math.ceil(count / cols);
  const gaps = (rows - 1) * SPREAD_GAP;

  // First estimate, with the number row as a fixed share of the card width...
  const widthLimit = (area.width - (cols - 1) * SPREAD_GAP) / cols;
  const heightLimit =
    (area.height - gaps) / (rows * (1 / CARD_ASPECT + NUMBER_SCALE * NUMBER_ROW_SCALE));
  let maxWidth = Math.min(widthLimit, heightLimit);
  if (count === 1) maxWidth = Math.min(maxWidth, screenWidth * 0.7);

  // ...then step down until the real, rounded sizes fit.
  let card = cardSize(maxWidth);
  let number = numberMetrics(card.width);
  while (card.width > 0 && rows * (number.height + card.height) + gaps > area.height) {
    card = cardSize(card.width - 2 / PIXEL);
    number = numberMetrics(card.width);
  }
  if (card.width <= 0 || card.height <= 0) {
    return { cardWidth: 0, cardHeight: 0, numberSize: 0, numberHeight: 0, centers: [] };
  }

  const rowHeight = number.height + card.height;
  const gridHeight = rows * rowHeight + gaps;
  const top = snapToPixel(area.y + (area.height - gridHeight) / 2);

  const centers: Spread['centers'] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const inRow = row === rows - 1 ? count - row * cols : cols;
    const rowWidth = inRow * card.width + (inRow - 1) * SPREAD_GAP;
    const left = snapToPixel(area.x + (area.width - rowWidth) / 2);
    centers.push({
      x: left + col * (card.width + SPREAD_GAP) + card.width / 2,
      y: top + row * (rowHeight + SPREAD_GAP) + number.height + card.height / 2,
    });
  }
  return {
    cardWidth: card.width,
    cardHeight: card.height,
    numberSize: number.size,
    numberHeight: number.height,
    centers,
  };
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
