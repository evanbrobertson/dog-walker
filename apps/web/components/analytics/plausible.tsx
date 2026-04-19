import Script from 'next/script';

/**
 * Plausible (self-hosted) analytics. Renders the <script> tag only when
 * NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set — safe to keep in the root layout.
 */
export function Plausible() {
  const domain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
  const host = process.env.NEXT_PUBLIC_PLAUSIBLE_HOST;
  if (!domain || !host) return null;

  return (
    <Script
      strategy="afterInteractive"
      defer
      data-domain={domain}
      src={`${host.replace(/\/$/, '')}/js/script.js`}
    />
  );
}
