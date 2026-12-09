import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { KeyRound, Settings2, ShieldCheck, UserMinus, Users } from 'lucide-react';
import { schema, getSettings } from '@orfesync/db-server';
import { db, requireAdmin } from '@/server/auth';
import { demoteAdmin } from '@/server/actions';
import { ActionButton } from '@/components/action-button';
import { PromoteAdminForm, SettingsForm } from '@/components/forms';
import { Badge, Card, CardBody, CardHeader, Initials, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fmtRelative } from '@/lib/utils';

export const metadata = { title: 'Réglages' };

export default async function SettingsPage() {
  const me = await requireAdmin();
  const d = db();
  const [settings, admins] = await Promise.all([
    getSettings(d),
    d.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email, twoFactorEnabled: schema.user.twoFactorEnabled, createdAt: schema.user.createdAt }).from(schema.user).where(eq(schema.user.role, 'admin')),
  ]);
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Réglages" description="Valeurs par défaut de l’admin, équipe et sécurité." />
      <div className="max-w-[900px] space-y-5">
        <Card>
          <CardHeader icon={<Settings2 />} title="Essais et invitations" />
          <CardBody><SettingsForm trialDays={settings['trial.defaultDays']} inviteDays={settings['invite.validityDays']} /></CardBody>
        </Card>

        <Card>
          <CardHeader icon={<Users />} title="Équipe admin" description="Accès complet à l’admin (jamais aux données des ateliers). La 2FA est exigée à la première connexion." />
          <ul className="divide-y border-t">
            {admins.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13.5px]">
                <Initials name={a.name} className="size-8" />
                <span className="min-w-0 flex-1"><span className="block font-medium">{a.name} {a.id === me.id && <span className="text-muted-foreground">(vous)</span>}</span><span className="block text-[12px] text-muted-foreground">{a.email} · depuis {fmtRelative(a.createdAt)}</span></span>
                <Badge tone={a.twoFactorEnabled ? 'success' : 'warning'} dot>{a.twoFactorEnabled ? '2FA active' : '2FA à activer'}</Badge>
                {a.id !== me.id && <ActionButton action={demoteAdmin.bind(null, a.id)} icon={<UserMinus />} label="Retirer" variant="ghost" danger confirmLabel="Retirer l’accès" confirm={{ title: `Retirer l’accès admin de ${a.name} ?`, description: 'Son compte redevient un compte atelier normal ; ses sessions admin sont fermées.' }} success="Accès retiré" />}
              </li>
            ))}
          </ul>
          <CardBody className="border-t pt-4"><PromoteAdminForm /></CardBody>
        </Card>

        <Card>
          <CardHeader icon={<ShieldCheck />} title="Ma sécurité" description="Mot de passe et double authentification (application TOTP : 1Password, Google Authenticator, Authy…)." />
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[13.5px]"><KeyRound className="size-4 text-brand-600" /> {me.twoFactorEnabled ? 'Double authentification active.' : 'Double authentification pas encore activée.'}</p>
            <Button asChild variant="outline" size="sm"><Link href="/securite">{me.twoFactorEnabled ? 'Changer le mot de passe, codes de secours' : 'Activer maintenant'}</Link></Button>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
