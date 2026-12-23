import { useCallback, useEffect, useRef, useState } from 'react';

/** A short message that disappears by itself. */
export function useStatusToast() {
  const [text, setText] = useState('');
  const timerRef = useRef(null);

  const showToast = useCallback((message) => {
    setText(message);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setText(''), 1500);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return [text, showToast];
}
