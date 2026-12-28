import { createContext } from 'react';

export type ToastTone = 'teal' | 'champagne' | 'burgundy' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
}

export interface ToastContextValue {
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);
