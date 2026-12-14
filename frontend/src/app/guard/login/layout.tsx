import type { Metadata } from 'next';

/**
 * Guard sign-in is a private entry point, not a landing page: it should never
 * appear in search results, but crawlers are still allowed to follow the links
 * on it (noindex, follow) rather than being blocked outright in robots.txt —
 * a blocked URL can still be indexed from external links, since the crawler
 * never gets to read the noindex.
 */
export const metadata: Metadata = {
  title: 'Guard Login | AegisLead',
  robots: { index: false, follow: true },
};

export default function GuardLoginLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <>{children}</>;
}
