import { useCallback, useEffect, useRef, useState } from 'react';

const TOAST_MS = 1500;

/** A short message that disappears by itself. */
export function useStatusToast() {
  const [text, setText] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showToast = useCallback((message: string) => {
    setText(message);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setText(''), TOAST_MS);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return [text, showToast] as const;
}
