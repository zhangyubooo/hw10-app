import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';

type TitleScreenProps = { onDismiss: () => void };

/**
 * The opening screen: only the title on black. A tap anywhere dismisses it;
 * it fades out when its parent stops rendering it.
 */
export function TitleScreen({ onDismiss }: TitleScreenProps) {
  return (
    <Animated.View exiting={FadeOut.duration(450)} style={styles.screen}>
      <Pressable
        style={styles.fill}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Unspoken"
        accessibilityHint="Tap to begin">
        <Text allowFontScaling={false} style={styles.title}>
          Unspoken
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const TITLE_SPACING = 12;

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.background,
  },
  fill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: Colors.card,
    fontSize: 22,
    fontWeight: '500',
    letterSpacing: TITLE_SPACING,
    textTransform: 'uppercase',
    // Letter spacing trails the last letter; shift so the word is truly centred.
    paddingLeft: TITLE_SPACING,
  },
});
