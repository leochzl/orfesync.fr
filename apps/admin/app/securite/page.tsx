import { requireAdminSession, twoFactorRequired } from '@/server/auth';
import { AuthFrame } from '@/components/auth-frame';
import { TwoFactorSetup } from '@/components/two-factor-setup';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sécurité' };

/** Activation de la 2FA (obligatoire avant d'entrer dans l'admin) et codes de secours. */
export default async function Security() {
  const me = await requireAdminSession();
  return (
    <AuthFrame>
      <TwoFactorSetup enabled={!!me.twoFactorEnabled} required={twoFactorRequired() && !me.twoFactorEnabled} email={me.email} />
    </AuthFrame>
  );
}
