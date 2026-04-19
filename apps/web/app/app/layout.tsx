import { CalendarDays, Dog, Home, Receipt, Settings } from 'lucide-react';
import Link from 'next/link';

import { requireOwner } from '@/lib/auth/session';
import { cn } from '@/lib/utils';

const nav = [
  { href: '/app', label: 'Home', icon: Home },
  { href: '/app/walks', label: 'Walks', icon: Dog },
  { href: '/app/schedule', label: 'Schedule', icon: CalendarDays },
  { href: '/app/billing', label: 'Billing', icon: Receipt },
  { href: '/app/settings', label: 'Settings', icon: Settings },
];

export default async function OwnerAppLayout({ children }: { children: React.ReactNode }) {
  await requireOwner();

  return (
    <div className="flex min-h-dvh flex-col bg-cream-50/40 pb-20">
      <main className="flex-1">{children}</main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border/70 bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-around px-4 py-2">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-md px-3 py-2 text-xs transition-colors hover:text-primary',
              )}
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
