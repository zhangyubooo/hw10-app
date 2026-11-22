import { Pressable, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { ButtonText, Colors } from '@/constants/theme';

type TextButtonProps = {
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  /** Overrides the default uppercase, letter-spaced button text. */
  textStyle?: StyleProp<TextStyle>;
};

/** A plain text button with a full-size (44pt) touch target. */
export function TextButton({ label, onPress, color = Colors.card, disabled, textStyle }: TextButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}>
      <Text style={[styles.text, { color }, textStyle]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dimmed: {
    opacity: 0.5,
  },
  text: {
    ...ButtonText,
  },
});
