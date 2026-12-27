import { useCallback, useEffect, useRef, useState } from 'react';
import { AsyncStorage } from '@/lib/storage';

/**
 * Bozza salvata sul telefono a ogni modifica: una telefonata, un crash o la batteria scarica
 * non devono far rifare le pagelle. `value` resta undefined finche' non e' stata letta.
 */
export function useDraft<T>(key: string) {
  const [value, setValue] = useState<T | null | undefined>(undefined);
  const closed = useRef(false);
  useEffect(() => {
    let on = true;
    void AsyncStorage.getItem(key).then((raw) => on && setValue(raw ? (JSON.parse(raw) as T) : null));
    return () => { on = false; };
  }, [key]);

  const save = useCallback((v: T) => {
    setValue(v);
    if (!closed.current) void AsyncStorage.setItem(key, JSON.stringify(v));
  }, [key]);
  /** Come save, ma parte dall'ultimo valore: utile quando i tocchi arrivano ravvicinati. */
  const update = useCallback((fn: (v: T | null) => T) => {
    setValue((old) => {
      const next = fn(old ?? null);
      if (!closed.current) void AsyncStorage.setItem(key, JSON.stringify(next));
      return next;
    });
  }, [key]);
  const clear = useCallback(() => {
    closed.current = true;
    return AsyncStorage.removeItem(key);
  }, [key]);
  return { value, save, update, clear };
}
