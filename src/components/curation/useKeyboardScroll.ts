import { useCallback, useEffect, useRef } from 'react';
import { Keyboard, TextInput } from 'react-native';
import type { LayoutChangeEvent, ScrollViewInstance } from 'react-native';

/**
 * Keeps the focused text field above the keyboard, with as much as fits of what follows it. Each
 * change of size counts: the keyboard makes the visible part smaller, typing the content longer.
 */
export function useKeyboardScroll() {
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const visibleHeightRef = useRef(0);
  const contentHeightRef = useRef(0);

  const showField = useCallback(() => {
    // The field of the previous question loses the focus before its keyboard is gone.
    const field = Keyboard.isVisible() && TextInput.State.currentlyFocusedInput();
    if (!field) return;
    const content = scrollViewRef.current?.getInnerViewRef();
    if (!content) return;
    field.measureLayout(content, (_x, top, _width, height) => {
      const visible = visibleHeightRef.current;
      const end = Math.max(0, contentHeightRef.current - visible);
      // In a text longer than the visible part, the last line matters more than the first.
      const y = Math.min(end, Math.max(top, top + height - visible));
      scrollViewRef.current?.scrollTo({ y, animated: true });
    });
  }, []);

  useEffect(() => {
    // iOS shrinks the scroll view along with the keyboard and stops any earlier scroll at the end
    // it has at that moment, so this waits until the keyboard is all the way up.
    const subscription = Keyboard.addListener('keyboardDidShow', showField);
    return () => subscription.remove();
  }, [showField]);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      visibleHeightRef.current = e.nativeEvent.layout.height;
      showField();
    },
    [showField],
  );

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = height;
      showField();
    },
    [showField],
  );

  return { scrollViewRef, onLayout, onContentSizeChange };
}
