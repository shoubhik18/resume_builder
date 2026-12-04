import type { Metadata } from 'next';
import { AppProviders } from '@/components/providers';
import '../index.css';

export const metadata: Metadata = {
  title: 'Get Hired | AI-Powered Enterprise Career Platform',
  description: 'AI-assisted resume builder, ATS keyword targeting, and professional enterprise career platform.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased min-h-screen bg-[#F8FAFC]">
        <AppProviders>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
