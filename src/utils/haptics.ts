import * as Haptics from 'expo-haptics';

// Haptics are a garnish: if the device can't play one (Low Power Mode, no
// Taptic Engine), the rejection is swallowed so it never surfaces as an error.
const ignore = () => undefined;

export function hapticLight() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore);
}

export function hapticMedium() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(ignore);
}

export function hapticWarning() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(ignore);
}
