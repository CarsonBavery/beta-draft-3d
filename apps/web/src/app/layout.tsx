import type { Metadata } from 'next';
import './globals.css';
import AppNav from './components/AppNav';

export const metadata: Metadata = {
  title: 'BetaDraft3D',
  description: 'Climbing gym route visualization and setting workflow platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppNav />
        {children}
      </body>
    </html>
  );
}
