import { CalendarDays, Dog, Home } from 'lucide-react';
import Link from 'next/link';

import { requireWalker } from '@/lib/auth/session';

const nav = [
  { href: '/walker', label: 'Today', icon: Home },
  { href: '/walker/schedule', label: 'Week', icon: CalendarDays },
  { href: '/walker/pets', label: 'Pets', icon: Dog },
];

export default async function WalkerLayout({ children }: { children: React.ReactNode }) {
  await requireWalker();
  return (
    <div className="flex min-h-dvh flex-col bg-cream-50/40 pb-20">
      <main className="flex-1">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border/70 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-around px-4 py-2">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex flex-col items-center gap-0.5 rounded-md px-3 py-2 text-xs hover:text-primary"
            >
              <item.icon className="size-5" aria-hidden />
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
