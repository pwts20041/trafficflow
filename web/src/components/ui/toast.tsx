'use client';

import { createContext, useCallback, useContext, useState } from 'react';

type Toast = { id: number; message: string; variant: 'info' | 'error' | 'success' };

const ToastContext = createContext<{
  toast: (message: string, variant?: Toast['variant']) => void;
} | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, variant: Toast['variant'] = 'info') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, variant }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={
              t.variant === 'error'
                ? 'rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg'
                : t.variant === 'success'
                  ? 'rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 shadow-lg'
                  : 'rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 shadow-lg'
            }
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
