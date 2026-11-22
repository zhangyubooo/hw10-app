import { memo } from 'react';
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
const VIEW_BOX = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;
const CORNER_RADIUS = VIEW_WIDTH * 0.06;
const BORDER_INSET = VIEW_WIDTH * 0.05;
const GLYPH_STROKE = 1.3;

/** The card surface and the thin inset ink border shared by front and back. */
function CardFrame() {
  return (
    <>
      <Rect width={VIEW_WIDTH} height={VIEW_HEIGHT} rx={CORNER_RADIUS} fill={Colors.card} />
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
    </>
  );
}

function GlyphShape({ shape }: { shape: Shape }) {
  const color = shape.gold ? Colors.gold : Colors.ink;
  const paint = shape.fill
    ? { fill: color, stroke: 'none' }
    : {
        fill: 'none',
        stroke: color,
        strokeWidth: GLYPH_STROKE,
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

type CardFaceProps = { card: Card; width: number };

/** A face-up card: index at the top, glyph in the middle, name at the bottom. */
export const CardFace = memo(function CardFace({ card, width }: CardFaceProps) {
  const lines = nameLines(card.name);
  const firstBaseline = lines.length === 1 ? 107 : 103.5;
  return (
    <Svg width={width} height={(width * VIEW_HEIGHT) / VIEW_WIDTH} viewBox={VIEW_BOX}>
      <CardFrame />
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
          <GlyphShape key={i} shape={shape} />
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
    </Svg>
  );
});

type CardBackProps = { width: number };

/**
 * The one back shared by all 78 cards. Ink only, and point-symmetric: rotating
 * it 180° gives the identical image, so a reversed card cannot be told apart
 * while face-down.
 */
export const CardBack = memo(function CardBack({ width }: CardBackProps) {
  const cx = VIEW_WIDTH / 2;
  const cy = VIEW_HEIGHT / 2;
  const outer = 18;
  const stroke = { fill: 'none', stroke: Colors.ink, strokeWidth: 0.9 };
  return (
    <Svg width={width} height={(width * VIEW_HEIGHT) / VIEW_WIDTH} viewBox={VIEW_BOX}>
      <CardFrame />
      <Circle cx={cx} cy={cy} r={outer} {...stroke} />
      <Polygon
        points={`${cx},${cy - outer} ${cx + outer},${cy} ${cx},${cy + outer} ${cx - outer},${cy}`}
        strokeLinejoin="round"
        {...stroke}
      />
      <Circle cx={cx} cy={cy} r={8} {...stroke} />
      <Line x1={cx} y1={cy - outer} x2={cx} y2={BORDER_INSET} {...stroke} />
      <Line x1={cx} y1={cy + outer} x2={cx} y2={VIEW_HEIGHT - BORDER_INSET} {...stroke} />
    </Svg>
  );
});
