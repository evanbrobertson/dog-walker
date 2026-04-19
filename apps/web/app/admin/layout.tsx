import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { requireWalker } from '@/lib/auth/session';

const navItems = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/households', label: 'Households' },
  { href: '/admin/standing-orders', label: 'Standing orders' },
  { href: '/admin/services', label: 'Services' },
  { href: '/admin/sync-health', label: 'Sync health' },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireWalker();

  return (
    <div className="flex min-h-dvh">
      <aside className="w-64 border-r border-border/50 bg-cream-50/60">
        <div className="p-6">
          <Link href="/admin" className="font-display text-xl tracking-tight">
            Admin
          </Link>
          <p className="mt-1 text-xs text-muted-foreground">{session.email}</p>
        </div>
        <nav className="space-y-1 px-3">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-md px-3 py-2 text-sm hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <form action="/logout" method="post" className="mt-8 px-3">
          <Button variant="ghost" size="sm" type="submit" className="w-full justify-start">
            Sign out
          </Button>
        </form>
      </aside>
      <div className="flex-1 p-8">{children}</div>
    </div>
  );
}
