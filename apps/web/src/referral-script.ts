/**
 * Parrainage (docs/9_PROPAGATION.md §5) : script inline, sans dépendance, exécuté sur toutes les pages du site.
 * - `?ref=CODE` → cookie `ofs_ref` 60 jours (domaine parent `.orfesync.fr` en production : l'app le lit aussi),
 *   avec `utm_source` dans `ofs_ref_src` ;
 * - au clic sur un lien d'inscription de l'app (`…/inscription`), ajoute `ref` (et `utm_source`) à l'adresse.
 * Ne modifie pas le DOM avant l'hydratation (le rendu statique reste identique) : les liens sont réécrits au clic.
 */
const DAYS = 60;
export const REFERRAL_SCRIPT = `(function(){try{
var RE=/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/,q=new URLSearchParams(location.search),r=(q.get('ref')||'').trim().toLowerCase();
var tail=';path=/;max-age=${DAYS * 86400};samesite=lax'+(/(^|\\.)orfesync\\.fr$/.test(location.hostname)?';domain=.orfesync.fr':'')+(location.protocol==='https:'?';secure':'');
if(RE.test(r)){document.cookie='ofs_ref='+r+tail;var s=(q.get('utm_source')||'').replace(/[^\\w-]/g,'').slice(0,40);if(s)document.cookie='ofs_ref_src='+s+tail;}
function get(n){var m=document.cookie.match(new RegExp('(?:^|; )'+n+'=([\\\\w-]+)'));return m?m[1]:null}
function fix(e){var a=e.target&&e.target.closest?e.target.closest('a[href*="/inscription"]'):null;if(!a)return;var c=get('ofs_ref');if(!c||!RE.test(c))return;
try{var u=new URL(a.href,location.href);if(u.searchParams.has('ref'))return;u.searchParams.set('ref',c);var s=get('ofs_ref_src');if(s&&!u.searchParams.has('utm_source'))u.searchParams.set('utm_source',s);a.href=u.toString()}catch(_){}}
document.addEventListener('click',fix,true);document.addEventListener('auxclick',fix,true);document.addEventListener('contextmenu',fix,true);
}catch(_){}})()`;
