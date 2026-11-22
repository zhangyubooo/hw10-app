/**
 * The complete 78-card deck as data. No images: every face is a list of
 * geometric primitives that `CardFace` draws with react-native-svg.
 *
 * Glyph coordinates live in a box centred on (0, 0) spanning x ∈ [-24, 24] and
 * y ∈ [-36, 36] (y grows downward), which is the middle 60% of the card.
 */

export type ShapeStyle = {
  /** Drawn in gold instead of ink. Each face has exactly one gold element. */
  gold?: boolean;
  /** Filled instead of stroked. */
  fill?: boolean;
};

export type Shape = ShapeStyle &
  (
    | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
    | { kind: 'circle'; cx: number; cy: number; r: number }
    | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
    | { kind: 'rect'; x: number; y: number; w: number; h: number }
    | { kind: 'poly'; points: number[]; closed: boolean }
    | { kind: 'path'; d: string }
  );

export type CardFaceDef = {
  /** Shown small at the top of the face. */
  index: string;
  shapes: Shape[];
};

export type Suit = 'wands' | 'cups' | 'swords' | 'pentacles';

export type Card = {
  /** Stable id, e.g. `major-00`, `cups-07`, `swords-queen`. */
  id: string;
  name: string;
  face: CardFaceDef;
};

// ---------------------------------------------------------------------------
// Primitive builders
// ---------------------------------------------------------------------------

const GOLD: ShapeStyle = { gold: true };
const DOT: ShapeStyle = { fill: true };

const r2 = (n: number) => Math.round(n * 100) / 100;

function line(x1: number, y1: number, x2: number, y2: number, style?: ShapeStyle): Shape {
  return { kind: 'line', x1, y1, x2, y2, ...style };
}

function circle(cx: number, cy: number, r: number, style?: ShapeStyle): Shape {
  return { kind: 'circle', cx, cy, r, ...style };
}

function ellipse(cx: number, cy: number, rx: number, ry: number, style?: ShapeStyle): Shape {
  return { kind: 'ellipse', cx, cy, rx, ry, ...style };
}

function rect(x: number, y: number, w: number, h: number, style?: ShapeStyle): Shape {
  return { kind: 'rect', x, y, w, h, ...style };
}

/** Closed polygon. */
function polygon(points: number[], style?: ShapeStyle): Shape {
  return { kind: 'poly', points, closed: true, ...style };
}

/** Open polyline. */
function polyline(points: number[], style?: ShapeStyle): Shape {
  return { kind: 'poly', points, closed: false, ...style };
}

function path(d: string, style?: ShapeStyle): Shape {
  return { kind: 'path', d, ...style };
}

/** ∞ centred on (cx, cy), `a` wide on each side and `b` tall on each side. */
function lemniscate(cx: number, cy: number, a: number, b: number, style?: ShapeStyle): Shape {
  const k = a * 0.3;
  const h = b * 1.33;
  return path(
    `M ${cx} ${cy} ` +
      `C ${cx + k} ${cy - h} ${cx + a} ${cy - h} ${cx + a} ${cy} ` +
      `C ${cx + a} ${cy + h} ${cx + k} ${cy + h} ${cx} ${cy} ` +
      `C ${cx - k} ${cy - h} ${cx - a} ${cy - h} ${cx - a} ${cy} ` +
      `C ${cx - a} ${cy + h} ${cx - k} ${cy + h} ${cx} ${cy} Z`,
    style,
  );
}

/** Crescent moon of radius r centred near (cx, cy), horns pointing right. */
function crescent(cx: number, cy: number, r: number, style?: ShapeStyle): Shape {
  const x = r2(cx + r * 0.3);
  const top = r2(cy - r * 0.954);
  const bottom = r2(cy + r * 0.954);
  return path(`M ${x} ${top} A ${r} ${r} 0 1 0 ${x} ${bottom} A ${r} ${r} 0 0 1 ${x} ${top} Z`, style);
}

/** Star with `points` tips, alternating between the outer and inner radius. */
function star(points: number, outer: number, inner: number, style?: ShapeStyle): Shape {
  const pts: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI * i) / points - Math.PI / 2;
    pts.push(r2(radius * Math.cos(angle)), r2(radius * Math.sin(angle)));
  }
  return polygon(pts, style);
}

/** `count` short lines radiating from the centre between two radii. */
function rays(count: number, from: number, to: number, style?: ShapeStyle): Shape[] {
  const out: Shape[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    out.push(line(r2(from * c), r2(from * s), r2(to * c), r2(to * s), style));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Major Arcana
// ---------------------------------------------------------------------------

const ROMAN = [
  '0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
  'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI',
];

const MAJORS: { name: string; shapes: Shape[] }[] = [
  {
    // A cliff edge with a small circle floating above it.
    name: 'The Fool',
    shapes: [polyline([-24, 2, 0, 2, 0, 32]), circle(0, -12, 5, GOLD)],
  },
  {
    // A vertical line with a lemniscate above it.
    name: 'The Magician',
    shapes: [line(0, -8, 0, 32), lemniscate(0, -22, 13, 6, GOLD)],
  },
  {
    // Two tall pillars with a crescent between them.
    name: 'The High Priestess',
    shapes: [rect(-23, -32, 8, 64), rect(15, -32, 8, 64), crescent(1, 0, 9, GOLD)],
  },
  {
    // A circle resting on top of a cross (Venus form).
    name: 'The Empress',
    shapes: [circle(0, -14, 12, GOLD), line(0, -2, 0, 30), line(-10, 14, 10, 14)],
  },
  {
    // A square with a smaller square centred inside it.
    name: 'The Emperor',
    shapes: [rect(-20, -20, 40, 40), rect(-8, -8, 16, 16, GOLD)],
  },
  {
    // A vertical line crossed by three bars that widen toward the bottom.
    name: 'The Hierophant',
    shapes: [
      line(0, -32, 0, 32),
      line(-7, -18, 7, -18, GOLD),
      line(-13, -4, 13, -4),
      line(-19, 10, 19, 10),
    ],
  },
  {
    // Two overlapping circles; the lens-shaped overlap is filled.
    name: 'The Lovers',
    shapes: [
      path('M 0 -12.69 A 15 15 0 0 1 0 12.69 A 15 15 0 0 1 0 -12.69 Z', { gold: true, fill: true }),
      circle(-8, 0, 15),
      circle(8, 0, 15),
    ],
  },
  {
    // A square sitting on two wheels.
    name: 'The Chariot',
    shapes: [rect(-16, -24, 32, 32), circle(-9, 14, 6, GOLD), circle(9, 14, 6, GOLD)],
  },
  {
    // A wide upward-opening arc with a lemniscate above it.
    name: 'Strength',
    shapes: [path('M -22 2 A 26 26 0 0 0 22 2'), lemniscate(0, -16, 13, 6, GOLD)],
  },
  {
    // A tall staff with a small diamond lantern at its top.
    name: 'The Hermit',
    shapes: [line(0, -18, 0, 34), polygon([0, -32, 5, -25, 0, -18, -5, -25], { gold: true, fill: true })],
  },
  {
    // A circle with eight spokes and a small inner circle.
    name: 'Wheel of Fortune',
    shapes: [circle(0, 0, 22), ...rays(8, 6, 22), circle(0, 0, 6, GOLD)],
  },
  {
    // A vertical line, a beam across the top, a small circle hanging from each end.
    name: 'Justice',
    shapes: [
      line(0, -26, 0, 32),
      line(-18, -26, 18, -26),
      line(-18, -26, -18, -17),
      line(18, -26, 18, -17),
      circle(-18, -12, 5, GOLD),
      circle(18, -12, 5, GOLD),
    ],
  },
  {
    // A line at the top, a line hanging from it, an inverted triangle, a small circle.
    name: 'The Hanged Man',
    shapes: [
      line(-18, -30, 18, -30),
      line(0, -30, 0, 0),
      polygon([-10, 0, 10, 0, 0, 16]),
      circle(0, 24, 4, GOLD),
    ],
  },
  {
    // A horizon with a half circle sitting on it, crossed by one long diagonal.
    name: 'Death',
    shapes: [
      line(-24, 10, 24, 10),
      path('M -12 10 A 12 12 0 0 1 12 10', GOLD),
      line(-20, 30, 20, -30),
    ],
  },
  {
    // An upward triangle (lower left) and a downward one (upper right), joined by a diagonal.
    name: 'Temperance',
    shapes: [
      polygon([-11, 6, -21, 24, -1, 24]),
      polygon([11, -6, 1, -24, 21, -24]),
      line(-11, 6, 11, -6, GOLD),
    ],
  },
  {
    // An inverted triangle with two short lines descending, each ending in a small circle.
    name: 'The Devil',
    shapes: [
      polygon([-18, -24, 18, -24, 0, 6], GOLD),
      line(-8, -7.3, -8, 14),
      line(8, -7.3, 8, 14),
      circle(-8, 18, 4),
      circle(8, 18, 4),
    ],
  },
  {
    // A tall narrow rectangle split by a zigzag, the top segment shifted sideways.
    name: 'The Tower',
    shapes: [
      polyline([-9, -2, -9, 32, 9, 32, 9, -8]),
      polyline([-4, -8, -4, -32, 14, -32, 14, -14]),
      polyline([-9, -2, -3, -8, 3, -2, 9, -8], GOLD),
    ],
  },
  {
    // One large eight-pointed star with seven small dots around it.
    name: 'The Star',
    shapes: [
      star(8, 15, 6.5, GOLD),
      ...Array.from({ length: 7 }, (_, i) => {
        const angle = (2 * Math.PI * i) / 7 - Math.PI / 2;
        return circle(r2(22 * Math.cos(angle)), r2(22 * Math.sin(angle)), 1.4, DOT);
      }),
    ],
  },
  {
    // A crescent above two short towers.
    name: 'The Moon',
    shapes: [crescent(0, -16, 12, GOLD), rect(-18, 10, 8, 22), rect(10, 10, 8, 22)],
  },
  {
    // A filled circle with twelve short radiating lines.
    name: 'The Sun',
    shapes: [circle(0, 0, 11, { gold: true, fill: true }), ...rays(12, 15, 22)],
  },
  {
    // A narrow trumpet pointing down from the top edge, three lines rising from the bottom.
    name: 'Judgement',
    shapes: [
      polygon([-7, -36, 7, -36, 0, 2], GOLD),
      line(-12, 34, -12, 18),
      line(0, 34, 0, 18),
      line(12, 34, 12, 18),
    ],
  },
  {
    // A tall ellipse, a small circle at its centre, one dot near each corner.
    name: 'The World',
    shapes: [
      ellipse(0, 0, 15, 26),
      circle(0, 0, 5, GOLD),
      circle(-20, -31, 1.5, DOT),
      circle(20, -31, 1.5, DOT),
      circle(-20, 31, 1.5, DOT),
      circle(20, 31, 1.5, DOT),
    ],
  },
];

// ---------------------------------------------------------------------------
// Minor Arcana
// ---------------------------------------------------------------------------

const SUITS: { suit: Suit; label: string }[] = [
  { suit: 'wands', label: 'Wands' },
  { suit: 'cups', label: 'Cups' },
  { suit: 'swords', label: 'Swords' },
  { suit: 'pentacles', label: 'Pentacles' },
];

/** One suit mark centred on (cx, cy); `s` is half its height. */
function suitMark(suit: Suit, cx: number, cy: number, s: number, gold: boolean): Shape[] {
  const style: ShapeStyle = gold ? GOLD : {};
  switch (suit) {
    case 'wands':
      // A vertical bar with one short diagonal tick near its top.
      return [
        line(cx, r2(cy - s), cx, r2(cy + s), style),
        line(cx, r2(cy - s * 0.45), r2(cx + s * 0.4), r2(cy - s * 0.85), style),
      ];
    case 'cups': {
      // A semicircle open at the top (a bowl) on a short stem.
      const r = r2(s * 0.6);
      return [
        path(`M ${r2(cx - r)} ${r2(cy - r)} A ${r} ${r} 0 0 0 ${r2(cx + r)} ${r2(cy - r)}`, style),
        line(cx, cy, cx, r2(cy + s * 0.7), style),
      ];
    }
    case 'swords':
      // A tall thin isosceles triangle pointing up, with a short crossbar near its base.
      return [
        polygon([cx, r2(cy - s), r2(cx - s * 0.2), r2(cy + s), r2(cx + s * 0.2), r2(cy + s)], style),
        line(r2(cx - s * 0.48), r2(cy + s * 0.55), r2(cx + s * 0.48), r2(cy + s * 0.55), style),
      ];
    case 'pentacles':
      // A circle with a dot at its centre.
      return [
        circle(cx, cy, r2(s * 0.7), style),
        circle(cx, cy, r2(Math.max(0.9, s * 0.12)), { ...style, fill: true }),
      ];
  }
}

/**
 * Pip arrangements for 2–10, shared by all four suits. Every arrangement is
 * mirror-symmetric left to right. The first position is the gold mark: the
 * top-centre one where there is one, otherwise the top-left one.
 */
const PIPS: Record<number, { size: number; at: [number, number][] }> = {
  2: { size: 11, at: [[0, -17], [0, 17]] },
  3: { size: 10, at: [[0, -24], [0, 0], [0, 24]] },
  4: { size: 10, at: [[-12, -15], [12, -15], [-12, 15], [12, 15]] },
  5: { size: 9, at: [[-12, -20], [12, -20], [0, 0], [-12, 20], [12, 20]] },
  6: { size: 9, at: [[-12, -22], [12, -22], [-12, 0], [12, 0], [-12, 22], [12, 22]] },
  7: { size: 7, at: [[-12, -24], [12, -24], [0, -12], [-12, 0], [12, 0], [-12, 24], [12, 24]] },
  8: {
    size: 7,
    at: [[-12, -24], [12, -24], [0, -12], [-12, 0], [12, 0], [0, 12], [-12, 24], [12, 24]],
  },
  9: {
    size: 7,
    at: [[-12, -27], [12, -27], [-12, -9], [12, -9], [0, 0], [-12, 9], [12, 9], [-12, 27], [12, 27]],
  },
  10: {
    size: 7,
    at: [
      [-12, -27], [12, -27], [0, -18], [-12, -9], [12, -9],
      [-12, 9], [12, 9], [0, 18], [-12, 27], [12, 27],
    ],
  },
};

const NUMBER_WORDS = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

function numberCard(suit: Suit, label: string, n: number): Card {
  const pips = PIPS[n];
  return {
    id: `${suit}-${String(n).padStart(2, '0')}`,
    name: `${NUMBER_WORDS[n - 2]} of ${label}`,
    face: {
      index: String(n),
      shapes: pips.at.flatMap(([x, y], i) => suitMark(suit, x, y, pips.size, i === 0)),
    },
  };
}

type Court = { rank: string; title: string; index: string; outline: Shape; markY: number; markSize: number };

const COURTS: Court[] = [
  { rank: 'page', title: 'Page', index: 'P', outline: rect(-20, -20, 40, 40), markY: 0, markSize: 11 },
  {
    rank: 'knight',
    title: 'Knight',
    index: 'Kn',
    outline: polygon([0, -26, -24, 20, 24, 20]),
    markY: 6,
    markSize: 9,
  },
  { rank: 'queen', title: 'Queen', index: 'Q', outline: circle(0, 0, 22), markY: 0, markSize: 11 },
  {
    rank: 'king',
    title: 'King',
    index: 'K',
    outline: polygon([0, -24, 24, 0, 0, 24, -24, 0]),
    markY: 0,
    markSize: 10,
  },
];

function buildMinors(): Card[] {
  const cards: Card[] = [];
  for (const { suit, label } of SUITS) {
    cards.push({
      id: `${suit}-ace`,
      name: `Ace of ${label}`,
      face: { index: 'A', shapes: suitMark(suit, 0, 0, 24, true) },
    });
    for (let n = 2; n <= 10; n++) {
      cards.push(numberCard(suit, label, n));
    }
    for (const court of COURTS) {
      cards.push({
        id: `${suit}-${court.rank}`,
        name: `${court.title} of ${label}`,
        face: {
          index: court.index,
          shapes: [court.outline, ...suitMark(suit, 0, court.markY, court.markSize, true)],
        },
      });
    }
  }
  return cards;
}

// ---------------------------------------------------------------------------
// The deck
// ---------------------------------------------------------------------------

export const DECK: readonly Card[] = [
  ...MAJORS.map((major, i) => ({
    id: `major-${String(i).padStart(2, '0')}`,
    name: major.name,
    face: { index: ROMAN[i], shapes: major.shapes },
  })),
  ...buildMinors(),
];

const CARDS_BY_ID = new Map(DECK.map((card) => [card.id, card]));

export function getCard(id: string): Card | undefined {
  return CARDS_BY_ID.get(id);
}

/** A card as it sits in a shuffled deck or a saved reading. */
export type DrawnCard = { cardId: string; reversed: boolean };

/**
 * A fresh shuffle: all 78 cards in random order (Fisher–Yates), each
 * independently upright or reversed with 50% probability.
 */
export function shuffleDeck(): DrawnCard[] {
  const ids = DECK.map((card) => card.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.map((cardId) => ({ cardId, reversed: Math.random() < 0.5 }));
}
