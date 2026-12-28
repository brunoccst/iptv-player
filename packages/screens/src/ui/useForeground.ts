import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** False while the app is in the background or the screen is off. */
export function useForeground() {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);
  return foreground;
}
