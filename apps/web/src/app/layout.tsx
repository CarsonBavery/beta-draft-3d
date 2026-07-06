import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BetaDraft3D',
  description: 'Climbing gym route visualization and setting workflow platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
