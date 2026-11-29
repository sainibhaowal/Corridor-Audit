import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './styles/globals.css';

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
  title: 'CorridorAudit — Intelligence Is All You Need for Settlement Forensics',
  description: 'Autonomous 4+1 agent fleet for cross-border settlement forensics. Deterministic tools. Zero drift. Cryptographic proof. Mozaik 6.0 powered.',
  keywords: [
    'settlement forensics',
    'cross-border payments',
    'FX spread analysis',
    'fee leakage detection',
    'SWIFT MT103',
    'ISO 20022',
    'corridor audit',
    'autonomous agents',
    'Mozaik AI',
  ],
  authors: [{ name: 'CorridorAudit Team' }],
  creator: 'CorridorAudit',
  publisher: 'CorridorAudit',
  robots: 'index, follow',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://corridoraudit.io',
    siteName: 'CorridorAudit',
    title: 'CorridorAudit — Intelligence Is All You Need for Settlement Forensics',
    description: 'Autonomous 4+1 agent fleet for cross-border settlement forensics. Deterministic tools. Zero drift. Cryptographic proof.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'CorridorAudit — Settlement Forensics Platform',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CorridorAudit — Intelligence Is All You Need for Settlement Forensics',
    description: 'Autonomous 4+1 agent fleet for cross-border settlement forensics. Deterministic tools. Zero drift. Cryptographic proof.',
    images: ['/og-image.png'],
  },
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/site.webmanifest',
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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var theme = localStorage.getItem("landing-theme");
                var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
                var initial = theme || (prefersDark ? "dark" : "light");
                document.documentElement.dataset.theme = initial;
                document.documentElement.classList.toggle("dark", initial === "dark");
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