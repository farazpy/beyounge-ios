import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type ToastTone = 'info' | 'success' | 'error' | 'water' | 'workout' | 'nutrition' | 'ai';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  isLong?: boolean;
}

interface ToastContextValue {
  currentToast: ToastItem | null;
  showToast: (message: string, tone?: ToastTone, isLong?: boolean) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  currentToast: null,
  showToast: () => {},
  dismissToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [currentToast, setCurrentToast] = useState<ToastItem | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCurrentToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info', isLong = false) => {
      if (!message.trim()) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      const item: ToastItem = { id: Date.now(), message: message.trim(), tone, isLong };
      setCurrentToast(item);
      timerRef.current = setTimeout(() => {
        setCurrentToast(null);
        timerRef.current = null;
      }, isLong ? 3400 : 2200);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ currentToast, showToast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
