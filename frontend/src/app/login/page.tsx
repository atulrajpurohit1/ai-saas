import type { Metadata } from 'next';
import LoginClient from './LoginClient';

/** Reads the `?register=1` flag the marketing site links with. */
const isRegisterView = (register: string | string[] | undefined) =>
  (Array.isArray(register) ? register[0] : register) === '1';

/**
 * Thin server wrapper around the (client) login screen so this route can
 * declare metadata. The one route serves two views — sign-in by default and
 * sign-up at `?register=1`, where the marketing site's "Select plan" button
 * lands (together with `?next=/settings/plan`) — so both the title and the
 * view itself are derived from that same parameter, and each view gets its
 * own title.
 *
 * Both views are noindex: an authentication screen has nothing to offer a
 * search result. `follow` stays on, and the pages are deliberately NOT
 * disallowed in robots.txt — a URL blocked from crawling can still be indexed
 * from an external link, because the crawler never gets to read the noindex.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { register } = await searchParams;

  return {
    title: isRegisterView(register)
      ? 'Create Your Account | AegisLead'
      : 'Sign In | AegisLead',
    robots: { index: false, follow: true },
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { register } = await searchParams;

  return <LoginClient initialRegister={isRegisterView(register)} />;
}
