import { useEffect, useState } from 'react';

// Gives the latest value only after it has stopped changing, so typing does not send a request per letter.
export function useDebounced<T>(value: T, wait = 180): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), wait);
    return () => clearTimeout(timer);
  }, [value, wait]);
  return settled;
}
