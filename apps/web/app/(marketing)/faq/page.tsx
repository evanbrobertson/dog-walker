export const metadata = { title: 'FAQ' };

const faqs = [
  {
    q: 'What does a walk report include?',
    a: 'Photos from the walk, a map of the route we took, a note on how your dog did, and flags for pee/poop/water intake.',
  },
  {
    q: 'How do I pay?',
    a: 'We invoice weekly in arrears. You get an email every Sunday night with a Stripe link. Pay when convenient.',
  },
  {
    q: 'Can I skip a week?',
    a: 'Yes — go to your Schedule page in the app and tap "skip" on any date. No fees, no explanation needed.',
  },
  {
    q: 'What if my dog is shy or has special needs?',
    a: 'Tell us in the Pet profile. Every walk is solo — your dog, no other dogs, no packs.',
  },
  {
    q: 'Is there a cancellation fee?',
    a: 'No fees for reschedules. Same-day cancellations (within 2 hours of the scheduled time) are billed at half rate.',
  },
];

export default function FaqPage() {
  return (
    <section className="container mx-auto max-w-prose py-16 md:py-24">
      <h1 className="font-display text-4xl tracking-tight md:text-5xl">FAQ</h1>
      <dl className="mt-10 space-y-8">
        {faqs.map((item) => (
          <div key={item.q}>
            <dt className="font-display text-xl">{item.q}</dt>
            <dd className="mt-2 text-muted-foreground">{item.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
