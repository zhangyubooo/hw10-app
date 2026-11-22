import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CardFace } from '@/components/card-art';
import { OrderNumberText } from '@/constants/theme';
import { getCard, type DrawnCard } from '@/data/deck';
import { computeSpread } from '@/utils/layout';

type SpreadViewProps = { cards: DrawnCard[] };

/**
 * A reading laid out face-up, with no animation: the same spread layout the
 * reveal uses, sized to whatever space this view is given.
 */
export function SpreadView({ cards }: SpreadViewProps) {
  const { width: screenWidth } = useWindowDimensions();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  const spread = size
    ? computeSpread(cards.length, { x: 0, y: 0, width: size.width, height: size.height }, screenWidth)
    : null;

  return (
    <View
      style={styles.container}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((prev) =>
          prev && prev.width === width && prev.height === height ? prev : { width, height },
        );
      }}>
      {spread && spread.cardWidth > 0
        ? cards.map((drawn, i) => {
            const card = getCard(drawn.cardId);
            const center = spread.centers[i];
            if (!card || !center) return null;
            const left = center.x - spread.cardWidth / 2;
            const top = center.y - spread.cardHeight / 2;
            return (
              <View
                key={i}
                style={[styles.cell, { left, top: top - spread.numberHeight, width: spread.cardWidth }]}>
                {/* The number is outside the rotated face, so it is always upright.
                    Its size and row height come from the spread, scaled to the cards. */}
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.number,
                    {
                      height: spread.numberHeight,
                      lineHeight: spread.numberHeight,
                      fontSize: spread.numberSize,
                    },
                  ]}>
                  {i + 1}
                </Text>
                <View
                  accessible
                  accessibilityLabel={`${card.name}${drawn.reversed ? ', reversed' : ''}`}
                  style={drawn.reversed ? styles.reversed : undefined}>
                  <CardFace card={card} width={spread.cardWidth} height={spread.cardHeight} />
                </View>
              </View>
            );
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  cell: {
    position: 'absolute',
  },
  number: {
    ...OrderNumberText,
  },
  reversed: {
    transform: [{ rotate: '180deg' }],
  },
});
