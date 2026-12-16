/**
 * Alerts and confirmations that work on the web build too.
 *
 * react-native-web's Alert.alert is an empty function, so on howell-forge.com/gcf an Alert never shows and a
 * confirm-before-delete never calls its callback (delete silently did nothing). These fall back to the
 * browser's own dialogs on web and use Alert on iOS / Android.
 */
import { Alert, Platform } from 'react-native';

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive: boolean;
};

let webConfirmHandler: ((req: ConfirmRequest) => Promise<boolean>) | null = null;

/** Web only: ConfirmProvider registers an in-app modal for confirmAction. */
export function registerConfirmHandler(handler: ((req: ConfirmRequest) => Promise<boolean>) | null): void {
  webConfirmHandler = handler;
}

export function notify(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}

/** Resolves true when the user confirms. */
export function confirmAction(title: string, message: string, confirmLabel = 'OK', destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') {
    const req: ConfirmRequest = { title, message, confirmLabel, destructive };
    if (webConfirmHandler) return webConfirmHandler(req);
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') return Promise.resolve(false);
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
