import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Alert } from '@/ui';
/** @type {import('react').Context<((message:string,severity?:string)=>void)|null>} */
const NotifierContext = createContext(null);
export function NotifierProvider({ children }) {
  const [toast, setToast] = useState(null);
  const notify = useCallback((message, severity = 'success') => setToast({ message, severity }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.severity === 'error' ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return (
    <NotifierContext.Provider value={notify}>
      {children}
      {toast && (
        <Alert className="ad-toast" severity={toast.severity} onClose={() => setToast(null)}>
          {toast.message}
        </Alert>
      )}
    </NotifierContext.Provider>
  );
}
export function useNotify() {
  const notify = useContext(NotifierContext);
  if (!notify) throw new Error('useNotify must be used inside NotifierProvider');
  return notify;
}
