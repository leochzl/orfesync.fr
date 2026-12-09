'use client';
import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, ServerCog } from 'lucide-react';
import { normalizeServer, pollLoginFlow, saveNextcloud, startLoginFlow, type LoginFlow } from '@/lib/sync/nextcloud';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';

/**
 * Connexion Nextcloud en 2 étapes, sans configuration :
 *  1. l'atelier saisit l'adresse de son Nextcloud ;
 *  2. on se connecte sur la page de son hébergeur et clique « Autoriser l'accès ».
 * Repli : saisie manuelle d'un mot de passe d'application (Nextcloud › Paramètres › Sécurité).
 */
export function NextcloudConnect({ onConnected, defaultServer = '', defaultLogin = '' }: { onConnected: () => void | Promise<void>; defaultServer?: string; defaultLogin?: string }) {
  const [server, setServer] = useState(defaultServer.replace(/^https:\/\//, ''));
  const [flow, setFlow] = useState<LoginFlow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [login, setLogin] = useState(defaultLogin);
  const [password, setPassword] = useState('');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const begin = async () => {
    setError(null); setBusy(true);
    try {
      const f = await startLoginFlow(server);
      setFlow(f);
      abort.current?.abort();
      abort.current = new AbortController();
      const creds = await pollLoginFlow(f, abort.current.signal);
      await saveNextcloud(creds);
      await onConnected();
    } catch (e) {
      if (!abort.current?.signal.aborted) setError((e as Error).message);
      setFlow(null);
    }
    setBusy(false);
  };
  const cancel = () => { abort.current?.abort(); setFlow(null); setBusy(false); };

  const saveManual = async () => {
    setError(null); setBusy(true);
    try {
      await saveNextcloud({ server: normalizeServer(server), loginName: login.trim(), appPassword: password.trim() });
      await onConnected();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  if (flow) {
    return (
      <div className="space-y-3">
        <p>Dernière étape : connectez-vous à votre Nextcloud, puis cliquez sur <b>« Autoriser l’accès »</b>. Revenez ensuite sur OrfèSync : la connexion se termine toute seule.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild><a href={flow.loginUrl} target="_blank" rel="noreferrer"><ExternalLink /> Se connecter à mon Nextcloud</a></Button>
          <Button variant="ghost" onClick={cancel}>Annuler</Button>
        </div>
        <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> En attente de votre autorisation…</p>
      </div>
    );
  }

  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void (manual ? saveManual() : begin()); }}>
      <Field label="Adresse de votre Nextcloud" hint="Celle que vous utilisez pour ouvrir Nextcloud dans le navigateur, par ex. cloud.mon-hebergeur.fr">
        <Input value={server} onChange={(e) => setServer(e.target.value)} placeholder="cloud.mon-hebergeur.fr" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
      </Field>
      {manual && (
        <>
          <Field label="Identifiant Nextcloud"><Input value={login} onChange={(e) => setLogin(e.target.value)} autoCapitalize="none" autoCorrect="off" required /></Field>
          <Field label="Mot de passe d’application" hint="Nextcloud › Paramètres personnels › Sécurité › « Créer un nouveau mot de passe d’application »"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono" required /></Field>
        </>
      )}
      {error && <p className="text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || !server.trim()}>{busy ? <Loader2 className="animate-spin" /> : <ServerCog />} {manual ? 'Connecter' : 'Continuer'}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => { setManual(!manual); setError(null); }}>{manual ? 'Connexion simple' : 'Connexion manuelle'}</Button>
      </div>
    </form>
  );
}
