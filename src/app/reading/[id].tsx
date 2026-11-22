import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SpreadView } from '@/components/spread-view';
import { TextButton } from '@/components/text-button';
import { Colors, Spacing } from '@/constants/theme';
import { deleteReading, loadReadings, type Reading } from '@/storage/readings';
import { formatDate } from '@/utils/format';

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; reading: Reading };

export default function ReadingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  // A malformed link can repeat the parameter; only ever treat it as one id.
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    loadReadings()
      .then((readings) => {
        if (!active) return;
        const reading = readings.find((item) => item.id === id);
        setState(reading ? { status: 'ready', reading } : { status: 'missing' });
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [id]);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/history');
  };

  const remove = async (readingId: string) => {
    setDeleting(true);
    try {
      await deleteReading(readingId);
      leave();
    } catch {
      setDeleting(false);
      Alert.alert("Couldn't delete this reading.", 'Please try again.');
    }
  };

  const confirmDelete = (readingId: string) => {
    Alert.alert('Delete this reading?', "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove(readingId) },
    ]);
  };

  if (state.status !== 'ready') {
    const message =
      state.status === 'missing'
        ? 'Reading not found.'
        : state.status === 'error'
          ? "Couldn't load this reading."
          : null;
    return (
      <View style={[styles.screen, styles.centered]}>
        <Stack.Screen options={{ title: '' }} />
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </View>
    );
  }

  const { reading } = state;
  return (
    <View
      style={[
        styles.screen,
        {
          paddingBottom: Math.max(insets.bottom, Spacing.md),
          paddingLeft: Spacing.md + insets.left,
          paddingRight: Spacing.md + insets.right,
        },
      ]}>
      <Stack.Screen options={{ title: formatDate(reading.createdAt) }} />
      <SpreadView cards={reading.cards} />
      <View style={styles.footer}>
        <TextButton
          label="DELETE"
          color={Colors.muted}
          disabled={deleting}
          onPress={() => confirmDelete(reading.id)}
        />
      </View>
    </View>
  );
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
  footer: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
