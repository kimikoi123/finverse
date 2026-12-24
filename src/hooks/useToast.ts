import { useState, useCallback, useRef } from 'react';

export interface Toast {
  id: string;
  message: string;
  createdAt: number;
  undoable: boolean;
  reward: boolean;
}

interface ToastHandle {
  onUndo?: () => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

export const TOAST_DURATION = 5000;

let nextId = 0;

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const handlesRef = useRef<Map<string, ToastHandle>>(new Map());

  // Closes a toast. The action it reported has already happened, so letting
  // it expire or dismissing it changes nothing else.
  const dismissToast = useCallback((id: string) => {
    const handle = handlesRef.current.get(id);
    if (handle) clearTimeout(handle.timeoutId);
    handlesRef.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Pass onUndo to give the toast an Undo button. Deletes take effect at
  // once — the item leaves the screen immediately — and onUndo brings it
  // back. Omit it for plain success/info/error toasts.
  const showToast = useCallback((message: string, onUndo?: () => void, reward = false): string => {
    const id = `toast-${++nextId}`;
    const now = Date.now();
    const timeoutId = setTimeout(() => dismissToast(id), TOAST_DURATION);
    handlesRef.current.set(id, { onUndo, timeoutId });
    // Preserve every undo action while keeping routine confirmations compact.
    setToasts((prev) => [
      ...prev.filter(t => t.undoable),
      { id, message, createdAt: now, undoable: onUndo !== undefined, reward },
    ]);
    return id;
  }, [dismissToast]);

  const undoToast = useCallback((id: string) => {
    const onUndo = handlesRef.current.get(id)?.onUndo;
    dismissToast(id);
    onUndo?.();
  }, [dismissToast]);

  return { toasts, showToast, undoToast, dismissToast, duration: TOAST_DURATION };
}
