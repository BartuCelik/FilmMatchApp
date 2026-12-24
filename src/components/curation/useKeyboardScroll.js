import { useCallback, useEffect, useRef } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';

/** Scrolls the focused text field above the keyboard. */
export function useKeyboardScroll() {
  const scrollViewRef = useRef(null);
  const scrollYRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const activeFieldRef = useRef(null);
  const timerRef = useRef(null);

  const scheduleScroll = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(
      () => {
        timerRef.current = null;
        const field = activeFieldRef.current?.current;
        if (!field || !scrollViewRef.current) return;

        const keyboardHeight = keyboardHeightRef.current > 0 ? keyboardHeightRef.current : 300;
        const visibleBottom = Dimensions.get('window').height - keyboardHeight - 8;
        // The button below the questions stays above the keyboard too.
        const marginAboveKeyboard = 96;

        field.measureInWindow((_x, y, _width, height) => {
          const overflow = y + height - (visibleBottom - marginAboveKeyboard);
          if (overflow <= 2) return;
          const nextY = Math.max(0, scrollYRef.current + overflow);
          scrollViewRef.current?.scrollTo({ y: nextY, animated: true });
        });
      },
      Platform.OS === 'ios' ? 90 : 160,
    );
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
    (inputRef) => {
      activeFieldRef.current = inputRef;
      scheduleScroll();
    },
    [scheduleScroll],
  );

  return { scrollViewRef, onScroll, onFieldFocus };
}
