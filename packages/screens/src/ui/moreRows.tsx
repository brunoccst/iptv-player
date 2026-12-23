import { createContext, useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { Platform, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useScreenHost } from '../host';

/** Rows a long list draws at first, and again each time its end comes near (DECISIONS.md#d-273). */
export const ROW_PAGE = 50;

/** Set by the scroll view around a long list: the list puts "draw more" here. */
export const MoreRows = createContext<RefObject<(() => void) | null> | null>(null);

/** For a scroll view's `onScroll`: asks for more rows within one screen of the end. */
export const onScrollNearEnd =
  (more: RefObject<(() => void) | null>) =>
  ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    if (contentSize.height - contentOffset.y - layoutMeasurement.height < layoutMeasurement.height) more.current?.();
  };

/**
 * Phones and desktop: how many of `total` rows to draw, ROW_PAGE at a time. `sensor` goes after the last row: on the
 * desktop the dialog or window scrolls, so the host's sensor tells when the end is in view.
 */
export function useMoreRows(total: number) {
  const [count, setCount] = useState(ROW_PAGE);
  const scroller = useContext(MoreRows);
  const { EndSensor } = useScreenHost();
  const more = useCallback(() => setCount((current) => current + ROW_PAGE), []);
  const hasMore = count < total;
  const latest = useRef(hasMore);
  latest.current = hasMore;
  useEffect(() => {
    if (!scroller) return;
    scroller.current = () => {
      if (latest.current) more();
    };
    return () => {
      scroller.current = null;
    };
  }, [scroller, more]);
  return { count, sensor: hasMore && Platform.OS === 'web' && EndSensor ? <EndSensor key={count} onReached={more} /> : null };
}
