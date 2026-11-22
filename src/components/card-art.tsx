import { memo, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

import { Colors } from '@/constants/theme';
import type { Card, Shape } from '@/data/deck';

// Every card is drawn in a 70 × 120 box (7:12), then scaled to its on-screen size.
const VIEW_WIDTH = 70;
const VIEW_HEIGHT = 120;
const CORNER_RADIUS = VIEW_WIDTH * 0.06;
const BORDER_INSET = VIEW_WIDTH * 0.05;
const GLYPH_STROKE = 1.3;
const THUMB_GLYPH_STROKE = 2.2;

/** How far a card's shadow reaches past its edge, in points. */
const SHADOW_REACH = 5;
/** The shadow is this many stacked translucent outlines, each one step wider. */
const SHADOW_STEPS = 5;
const SHADOW_STEP_OPACITY = 0.07;
const SHADOW_OUTLINES = Array.from({ length: SHADOW_STEPS }, (_, i) => SHADOW_STEPS - i);

/**
 * Transparent margin, in whole points, drawn around every card inside its
 * bitmap. It does two jobs:
 *
 * - iOS does not antialias the edge of a layer, so a rotated card whose
 *   surface reached the edge of its bitmap would have stair-stepped sides.
 *   With the margin, the card's edge is antialiased drawing inside the bitmap.
 * - It holds the card's soft shadow. The shadow is part of the same bitmap,
 *   rasterised once with the card, so it falls on whatever card lies beneath
 *   and costs nothing extra to move or rotate: no per-frame shadow rendering.
 */
const BLEED = SHADOW_REACH + 1;

type CardSvgProps = {
  width: number;
  height: number;
  border?: boolean;
  shadow?: boolean;
  children?: ReactNode;
};

/**
 * The card surface, optionally with the thin inset ink border shared by front
 * and back. It lays out as exactly `width` × `height`; the bleed hangs outside.
 * Pass sizes from `cardSize()` so the bitmap is a whole number of pixels.
 */
function CardSvg({ width, height, border = true, shadow = true, children }: CardSvgProps) {
  // The 70 × 120 drawing maps onto exactly width × height points.
  const bleedX = (BLEED * VIEW_WIDTH) / width;
  const bleedY = (BLEED * VIEW_HEIGHT) / height;
  // One shadow step, in drawing units.
  const step = (SHADOW_REACH / SHADOW_STEPS) * (VIEW_WIDTH / width);
  return (
    <Svg
      width={width + BLEED * 2}
      height={height + BLEED * 2}
      viewBox={`${-bleedX} ${-bleedY} ${VIEW_WIDTH + bleedX * 2} ${VIEW_HEIGHT + bleedY * 2}`}
      preserveAspectRatio="none"
      style={styles.bleed}>
      {/* Widest first: the outlines pile up toward the card's edge, where the
          shadow is darkest, and thin out to nothing at its reach. */}
      {shadow
        ? SHADOW_OUTLINES.map((n) => (
            <Rect
              key={n}
              x={-n * step}
              y={-n * step}
              width={VIEW_WIDTH + n * step * 2}
              height={VIEW_HEIGHT + n * step * 2}
              rx={CORNER_RADIUS + n * step}
              fill="#000"
              fillOpacity={SHADOW_STEP_OPACITY}
            />
          ))
        : null}
      <Rect width={VIEW_WIDTH} height={VIEW_HEIGHT} rx={CORNER_RADIUS} fill={Colors.card} />
      {border ? (
        <Rect
          x={BORDER_INSET}
          y={BORDER_INSET}
          width={VIEW_WIDTH - BORDER_INSET * 2}
          height={VIEW_HEIGHT - BORDER_INSET * 2}
          rx={CORNER_RADIUS * 0.5}
          fill="none"
          stroke={Colors.ink}
          strokeWidth={0.6}
        />
      ) : null}
      {children}
    </Svg>
  );
}

const styles = StyleSheet.create({
  bleed: { margin: -BLEED },
});

function GlyphShape({ shape, strokeWidth }: { shape: Shape; strokeWidth: number }) {
  const color = shape.gold ? Colors.gold : Colors.ink;
  const paint = shape.fill
    ? { fill: color, stroke: 'none' }
    : {
        fill: 'none',
        stroke: color,
        strokeWidth,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
      };

  switch (shape.kind) {
    case 'line':
      return <Line x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} {...paint} />;
    case 'circle':
      return <Circle cx={shape.cx} cy={shape.cy} r={shape.r} {...paint} />;
    case 'ellipse':
      return <Ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...paint} />;
    case 'rect':
      return <Rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} {...paint} />;
    case 'poly':
      return shape.closed ? (
        <Polygon points={shape.points.join(' ')} {...paint} />
      ) : (
        <Polyline points={shape.points.join(' ')} {...paint} />
      );
    case 'path':
      return <Path d={shape.d} {...paint} />;
  }
}

/** Long names break into two balanced lines so they always fit the card. */
function nameLines(name: string): string[] {
  const upper = name.toUpperCase();
  if (upper.length <= 12) return [upper];
  const words = upper.split(' ');
  let best = [upper];
  let bestLength = upper.length;
  for (let i = 1; i < words.length; i++) {
    const first = words.slice(0, i).join(' ');
    const second = words.slice(i).join(' ');
    const longest = Math.max(first.length, second.length);
    if (longest < bestLength) {
      best = [first, second];
      bestLength = longest;
    }
  }
  return best;
}

type CardFaceProps = {
  card: Card;
  width: number;
  height: number;
  /**
   * For thumbnails: no name and no border, which are too fine to draw at that
   * size, and a heavier glyph stroke so the figure still reads.
   */
  simplified?: boolean;
};

/** A face-up card: index at the top, glyph in the middle, name at the bottom. */
export const CardFace = memo(function CardFace({ card, width, height, simplified }: CardFaceProps) {
  const lines = simplified ? [] : nameLines(card.name);
  const firstBaseline = lines.length === 1 ? 107 : 103.5;
  return (
    <CardSvg width={width} height={height} border={!simplified} shadow={!simplified}>
      <SvgText
        x={VIEW_WIDTH / 2}
        y={15.5}
        fontSize={7}
        fontWeight="500"
        letterSpacing={0.6}
        textAnchor="middle"
        fill={Colors.ink}>
        {card.face.index}
      </SvgText>
      <G transform="translate(35 57)">
        {card.face.shapes.map((shape, i) => (
          <GlyphShape
            key={i}
            shape={shape}
            strokeWidth={simplified ? THUMB_GLYPH_STROKE : GLYPH_STROKE}
          />
        ))}
      </G>
      {lines.map((text, i) => (
        <SvgText
          key={text}
          x={VIEW_WIDTH / 2}
          y={firstBaseline + i * 6.6}
          fontSize={4.9}
          fontWeight="600"
          letterSpacing={0.55}
          textAnchor="middle"
          fill={Colors.ink}>
          {text}
        </SvgText>
      ))}
    </CardSvg>
  );
});

type CardBackProps = { width: number; height: number };

/**
 * The one back shared by all 78 cards. Ink only, and point-symmetric: rotating
 * it 180° gives the identical image, so a reversed card cannot be told apart
 * while face-down.
 */
export const CardBack = memo(function CardBack({ width, height }: CardBackProps) {
  const cx = VIEW_WIDTH / 2;
  const cy = VIEW_HEIGHT / 2;
  const outer = 18;
  const stroke = { fill: 'none', stroke: Colors.ink, strokeWidth: 0.9 };
  return (
    <CardSvg width={width} height={height}>
      <Circle cx={cx} cy={cy} r={outer} {...stroke} />
      <Polygon
        points={`${cx},${cy - outer} ${cx + outer},${cy} ${cx},${cy + outer} ${cx - outer},${cy}`}
        strokeLinejoin="round"
        {...stroke}
      />
      <Circle cx={cx} cy={cy} r={8} {...stroke} />
      <Line x1={cx} y1={cy - outer} x2={cx} y2={BORDER_INSET} {...stroke} />
      <Line x1={cx} y1={cy + outer} x2={cx} y2={VIEW_HEIGHT - BORDER_INSET} {...stroke} />
    </CardSvg>
  );
});
