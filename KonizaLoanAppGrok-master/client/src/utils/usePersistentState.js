import { useEffect, useState, useRef } from 'react';

// usePersistentState(key, initialValue)
// - Persists value to localStorage under the given key.
// - Restores on mount; ignores SSR.
export default function usePersistentState(key, initialValue) {
  const [value, setValue] = useState(() => {
    if (typeof window === 'undefined') return initialValue;
    try {
      const raw = window.localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const first = useRef(true);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      // Avoid overwriting existing storage with initialValue on first effect run if it came from storage
      if (first.current) { first.current = false; }
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);

  return [value, setValue];
}
