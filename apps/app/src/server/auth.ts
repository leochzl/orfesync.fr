import 'server-only';
import { createAuth, type Auth } from '@orfesync/auth';

let devInstance: Auth | undefined;
const build = () =>
  createAuth({
    appUrl: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:6301',
    crossSubDomain: true,
    allowSignUp: process.env.AUTH_OPEN_SIGNUP !== '0',
    startTrialOnSignIn: true,
  });

/** Instance par requête en production (Workers, bug #10315) ; mémoïsée en dev. */
export function getAuth() {
  if (process.env.NODE_ENV !== 'production') return (devInstance ??= build());
  return build();
}
