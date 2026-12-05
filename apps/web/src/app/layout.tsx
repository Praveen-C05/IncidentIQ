import type { Metadata } from 'next';
import { QueryProvider } from '@/components/providers/query-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'IncidentIQ | AI-Native SRE & DevOps Intelligence Platform',
  description:
    'Transform reactive alert firefighting into evidence-based diagnosis, controlled remediation, and continuous reliability.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-800">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
