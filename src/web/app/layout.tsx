import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import '../styles/globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'CorridorAudit — Settlement Forensics',
  description:
    'Cross-border settlement, FX spread, and fee forensics powered by deterministic agents.',
  manifest: '/site.webmanifest',
  icons: {
    icon: '/favicon.svg',
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#080d12' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default async function WebRootLayout({ children }: { children: ReactNode }) {
  const savedTheme = (await cookies()).get('corridor-theme')?.value;
  const initialTheme = savedTheme === 'light' ? 'light' : 'dark';

  return (
    <html
      lang="en"
      data-theme={initialTheme}
      className={`${inter.variable} ${jetbrainsMono.variable} ${initialTheme === 'dark' ? 'dark' : ''}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var cookieTheme = document.cookie.match(/(?:^|;\\s*)corridor-theme=(light|dark)(?:;|$)/)?.[1];
                var theme = cookieTheme || localStorage.getItem("corridor-theme") || localStorage.getItem("landing-theme");
                var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
                var initial = theme || (prefersDark ? "dark" : "light");
                document.documentElement.dataset.theme = initial;
                document.documentElement.classList.toggle("dark", initial === "dark");
                if (!cookieTheme) document.cookie = "corridor-theme=" + initial + "; Path=/; Max-Age=31536000; SameSite=Lax";
              } catch {
                document.documentElement.dataset.theme = "dark";
                document.documentElement.classList.add("dark");
              }
            `,
          }}
        />
      </head>
      <body className="font-sans antialiased bg-white dark:bg-slate-950 text-slate-900 dark:text-white">
        {children}
      </body>
    </html>
  );
}
