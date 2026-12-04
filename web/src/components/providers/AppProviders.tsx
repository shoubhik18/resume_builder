'use client';

import React from 'react';
import { Toaster } from 'react-hot-toast';
import { AppProvider } from '@/context/AppContext';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      {children}
      <Toaster
        position="top-right"
        gutter={8}
        containerClassName="no-print"
        toastOptions={{
          className: 'no-print',
          duration: 3500,
          style: {
            background: '#ffffff',
            color: '#0F172A',
            border: '1px solid #E2E8F0',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)',
            borderRadius: '14px',
            padding: '12px 16px',
            fontSize: '13px',
            fontWeight: 500,
            fontFamily: 'inherit',
          },
          success: {
            iconTheme: {
              primary: '#10B981',
              secondary: '#ffffff',
            },
          },
          error: {
            iconTheme: {
              primary: '#EF4444',
              secondary: '#ffffff',
            },
          },
        }}
      />
    </AppProvider>
  );
}
