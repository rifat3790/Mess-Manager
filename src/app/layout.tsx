import type { Metadata, Viewport } from 'next';
import { Anek_Bangla } from 'next/font/google';
import './globals.css';
import { InstallProvider } from '@/components/shell/InstallPrompt';
import { AppShell } from '@/components/shell/AppShell';
import { ServiceWorker } from '@/components/shell/ServiceWorker';
import { AuthProvider } from '@/context/AuthContext';
import { APP_NAME } from '@/lib/config';
import { DataProvider } from '@/lib/data';
import ToastProvider from '@/providers/ToastProvider';

const anek = Anek_Bangla({ subsets: ['bengali', 'latin'], variable: '--font-anek', display: 'swap' });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: 'মিল, বাজার, জমা আর খরচের হিসাব এক জায়গায়।',
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: 'মেস', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  // This is a private app. Only signed-in members have anything to see.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

/** The browser may offer installation before React has loaded, so keep the event for later. */
const keepInstallEvent = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.installEvent=e;dispatchEvent(new Event('install-ready'))})`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={anek.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: keepInstallEvent }} />
      </head>
      <body suppressHydrationWarning>
        <DataProvider>
          <AuthProvider>
            <InstallProvider>
              <AppShell>{children}</AppShell>
            </InstallProvider>
          </AuthProvider>
        </DataProvider>
        <ToastProvider />
        <ServiceWorker />
      </body>
    </html>
  );
}
