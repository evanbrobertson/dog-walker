import Link from 'next/link';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border/50 bg-background/80 backdrop-blur">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/" className="font-display text-xl tracking-tight">
            Dog Walker
          </Link>
          <nav className="flex items-center gap-6 text-sm">
            <Link href="/services" className="hover:text-primary">
              Services
            </Link>
            <Link href="/about" className="hover:text-primary">
              About
            </Link>
            <Link href="/faq" className="hover:text-primary">
              FAQ
            </Link>
            <Link
              href="/book"
              className="rounded-md bg-accent px-4 py-2 text-accent-foreground hover:opacity-90"
            >
              Book a walk
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border/50 bg-cream-50">
        <div className="container flex flex-col items-center gap-3 py-8 text-xs text-muted-foreground md:flex-row md:justify-between">
          <p>&copy; 2026 Dog Walker. Built with care.</p>
          <div className="flex gap-4">
            <Link href="/login">Sign in</Link>
            <Link href="/contact">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
