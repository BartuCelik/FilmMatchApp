import { Alert, Platform } from 'react-native';
import type { AlertButton } from 'react-native';

/**
 * `Alert.alert` that also works in the browser, where React Native's own does nothing. The browser
 * names the buttons itself, so there a question has two: cancel and the one that acts.
 */
export function showAlert(...args: [title: string, body?: string, buttons?: AlertButton[]]) {
  if (Platform.OS !== 'web') {
    Alert.alert(...args);
    return;
  }
  const [title, body, buttons] = args;
  const text = body ? `${title}\n\n${body}` : title;
  if (!buttons) window.alert(text);
  else if (window.confirm(text)) buttons.find(({ style }) => style !== 'cancel')?.onPress?.();
}
