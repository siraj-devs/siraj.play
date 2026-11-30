import { ToastProvider } from '@/components/ui/toast';
import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'مِضمار',
  description: 'حيث يبدأ التحدّي!',
  robots: { index: false, follow: false },
  appleWebApp: {
    title: 'مِضمار',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0e7c5e',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Kufam:wght@400;500;600;700;800;900&family=Tajawal:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh font-tajawal">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
