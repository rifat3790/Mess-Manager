'use client';

import { Toaster } from 'react-hot-toast';

const icon = (primary: string) => ({ iconTheme: { primary, secondary: '#fff' } });

export default function ToastProvider() {
  return (
    <Toaster
      position="top-center"
      containerStyle={{ top: 'calc(1rem + env(safe-area-inset-top))' }}
      toastOptions={{
        duration: 3000,
        style: {
          background: '#071f19', color: '#fff', borderRadius: '0.75rem', padding: '10px 14px', fontWeight: 500,
          boxShadow: '0 16px 48px -12px rgb(7 31 25 / 0.35)',
        },
        success: icon('#16805f'),
        error: { ...icon('#d14335'), duration: 5000 },
      }}
    />
  );
}
