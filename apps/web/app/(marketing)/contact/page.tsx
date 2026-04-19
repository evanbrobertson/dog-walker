export const metadata = { title: 'Contact' };

export default function ContactPage() {
  return (
    <section className="container mx-auto max-w-prose py-16 md:py-24">
      <h1 className="font-display text-4xl tracking-tight md:text-5xl">Contact</h1>
      <p className="mt-6 text-muted-foreground">
        Questions? Want to talk before booking? Email us directly —{' '}
        <a className="underline" href="mailto:hello@example.com">
          hello@example.com
        </a>
        .
      </p>
    </section>
  );
}
