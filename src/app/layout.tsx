import type { Metadata, Viewport } from 'next';
import { Anek_Bangla } from 'next/font/google';
import './globals.css';
import { InstallProvider } from '@/components/shell/InstallPrompt';
import { AppShell } from '@/components/shell/AppShell';
import { ServiceWorker } from '@/components/shell/ServiceWorker';
import { AuthProvider } from '@/context/AuthContext';
import { APP_NAME } from '@/lib/config';
import { LanguageBoundary, PreferencesProvider } from '@/context/PreferencesContext';
import { DataProvider } from '@/lib/data';
import { HEAD_SCRIPT } from '@/lib/head-script';
import ToastProvider from '@/providers/ToastProvider';

const anek = Anek_Bangla({ subsets: ['latin', 'bengali'], variable: '--font-anek', display: 'swap' });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: 'Meals, bazaar, deposits and expenses in one place.',
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: 'Mess', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  // This is a private app. Only signed-in members have anything to see.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <PreferencesProvider>
          <DataProvider>
            <AuthProvider>
              <LanguageBoundary>
                <InstallProvider>
                  <AppShell>{children}</AppShell>
                </InstallProvider>
              </LanguageBoundary>
            </AuthProvider>
          </DataProvider>
        </PreferencesProvider>
        <ToastProvider />
        <ServiceWorker />
      </body>
    </html>
  );
}
