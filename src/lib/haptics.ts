import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const on = Platform.OS !== 'web';
/** Uno scatto della ghiera: scelta di un voto, di una risposta, di un filtro. */
export const tick = () => void (on && Haptics.selectionAsync().catch(() => {}));
export const thud = () => void (on && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}));
export const success = () => void (on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}));
export const warning = () => void (on && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}));
