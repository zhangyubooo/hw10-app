import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardFace } from '@/components/card-art';
import { Colors, Spacing } from '@/constants/theme';
import { getCard } from '@/data/deck';
import { loadReadings, type Reading } from '@/storage/readings';
import { formatCount, formatDateTime } from '@/utils/format';
import { cardSize } from '@/utils/layout';

const THUMB = cardSize(24);

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; readings: Reading[] };

function ReadingRow({ reading, onPress }: { reading: Reading; onPress: (id: string) => void }) {
  return (
    <Pressable
      onPress={() => onPress(reading.id)}
      accessibilityRole="button"
      accessibilityLabel={`${formatDateTime(reading.createdAt)}, ${formatCount(reading.cards.length)}`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.rowHeader}>
        <Text style={styles.date}>{formatDateTime(reading.createdAt)}</Text>
        <Text style={styles.count}>{formatCount(reading.cards.length)}</Text>
      </View>
      <View style={styles.thumbs}>
        {reading.cards.map((drawn, i) => {
          const card = getCard(drawn.cardId);
          if (!card) return null;
          return (
            <View key={i} style={drawn.reversed ? styles.reversed : undefined}>
              <CardFace card={card} width={THUMB.width} height={THUMB.height} simplified />
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  // Reload whenever the screen comes into focus, so a reading that was just
  // revealed or deleted is reflected immediately.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadReadings()
        .then((readings) => {
          if (active) setState({ status: 'ready', readings });
        })
        .catch(() => {
          if (active) setState({ status: 'error' });
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const openReading = (id: string) => router.push({ pathname: '/reading/[id]', params: { id } });

  if (state.status === 'loading') {
    return <View style={styles.screen} />;
  }

  if (state.status === 'error' || state.readings.length === 0) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <Text style={styles.message}>
          {state.status === 'error' ? "Couldn't load readings." : 'No readings yet.'}
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={{
        paddingBottom: insets.bottom + Spacing.md,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
      data={state.readings}
      keyExtractor={(reading) => reading.id}
      renderItem={({ item }) => <ReadingRow reading={item} onPress={openReading} />}
      ItemSeparatorComponent={Separator}
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  message: {
    color: Colors.muted,
    fontSize: 15,
  },
  row: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm + Spacing.xs,
  },
  rowPressed: {
    backgroundColor: '#17171A',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  date: {
    color: Colors.card,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  count: {
    color: Colors.muted,
    fontSize: 13,
  },
  thumbs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  reversed: {
    transform: [{ rotate: '180deg' }],
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.md,
    backgroundColor: '#2A2926',
  },
});
