import { useCallback, useEffect, useRef } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';

/** The field is measured a moment after the focus or the keyboard event. */
const SCROLL_DELAY_MS = Platform.OS === 'ios' ? 90 : 160;
/** Used until the keyboard has reported its real height. */
const ASSUMED_KEYBOARD_HEIGHT = 300;
const KEYBOARD_GAP = 8;
/** The button below the questions stays above the keyboard too. */
const BUTTON_SPACE = 96;
/** A smaller overlap is not worth a scroll. */
const TOLERANCE = 2;

/** Scrolls the focused text field above the keyboard. */
export function useKeyboardScroll() {
  const scrollViewRef = useRef(null);
  const scrollYRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const activeFieldRef = useRef(null);
  const timerRef = useRef(null);

  const scheduleScroll = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const field = activeFieldRef.current?.current;
      if (!field || !scrollViewRef.current) return;

      const keyboardHeight = keyboardHeightRef.current || ASSUMED_KEYBOARD_HEIGHT;
      const visibleBottom =
        Dimensions.get('window').height - keyboardHeight - KEYBOARD_GAP - BUTTON_SPACE;

      field.measureInWindow((_x, y, _width, height) => {
        const overflow = y + height - visibleBottom;
        if (overflow <= TOLERANCE) return;
        const nextY = Math.max(0, scrollYRef.current + overflow);
        scrollViewRef.current?.scrollTo({ y: nextY, animated: true });
      });
    }, SCROLL_DELAY_MS);
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      keyboardHeightRef.current = e.endCoordinates.height;
      scheduleScroll();
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [scheduleScroll]);

  const onScroll = useCallback((e) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
  }, []);

  const onFieldFocus = useCallback(
    (fieldRef) => {
      activeFieldRef.current = fieldRef;
      scheduleScroll();
    },
    [scheduleScroll],
  );

  return { scrollViewRef, onScroll, onFieldFocus };
}
