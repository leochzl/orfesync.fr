import Link from 'next/link';
import { isFileNameAlt, type SiteImage, type TextBlock } from '@orfesync/site-kit';
import type { AboutProps, ContactProps, LegalProps, StatusProps, ThankYouProps } from '@/core/theme';
import { ClearCart } from '@/core/cart';
import { SiteImg } from '@/core/components';
import { ArrowLink, Eyebrow, InstagramIcon, Logo, PageHead, Prose, instagramHandle } from './parts';
import { ContactForm } from './contact-form';
import { Stage } from './stage';

/**
 * À propos, sur le modèle d'une interview : chapô sur la photo, une photo à côté des premières questions, une
 * galerie, puis la suite à côté de la dernière photo. La découpe suit les intertitres ; sans photo, texte seul.
 */
function aboutLayout(blocks: TextBlock[], images: SiteImage[]) {
  const heads = blocks.flatMap((b, i) => (b.kind === 'h' ? [i] : []));
  const n = heads.length;
  const firstCount = n >= 4 ? Math.max(1, Math.floor(n / 3)) : Math.ceil(n / 2);
  const cut = n > 1 ? heads[firstCount] ?? blocks.length : blocks.length;
  let first = blocks.slice(0, cut);
  let second = blocks.slice(cut);
  // Signature (« Interview par … ») : dernier paragraphe court, mis à part.
  const last = (second.length ? second : first).at(-1);
  const sign = last?.kind === 'p' && last.text.length < 60 && blocks.length > 2 ? last.text : undefined;
  if (sign) {
    if (second.length) second = second.slice(0, -1);
    else first = first.slice(0, -1);
  }
  const firstImage = images[0];
  const secondImage = second.length && images.length >= 2 ? images[images.length - 1] : undefined;
  const gallery = images.slice(1, secondImage ? -1 : undefined);
  return { first, second, sign, firstImage, secondImage, gallery };
}

function AboutSpread({ blocks, image, flipped }: { blocks: TextBlock[]; image?: SiteImage; flipped?: boolean }) {
  if (!blocks.length) return null;
  return (
    <section className={`cap-about__spread${image ? ' has-image' : ''}${flipped ? ' is-flipped' : ''}`}>
      <div className="cap-wrap cap-about__grid">
        {image && (
          <figure className="cap-about__figure">
            <SiteImg image={image} sizes="(min-width: 900px) 45vw, 100vw" />
            {image.alt && !isFileNameAlt(image.alt) && <figcaption>{image.alt}</figcaption>}
          </figure>
        )}
        <Prose blocks={blocks} className="cap-about__text" />
      </div>
    </section>
  );
}

export function About({ site, title, lead, blocks }: AboutProps) {
  const { first, second, sign, firstImage, secondImage, gallery } = aboutLayout(blocks, site.content.about.images);
  return (
    <>
      <Stage size={lead ? 'tall' : 'band'} label={title}>
        <div className="cap-wrap cap-stage__content">
          <h1 className="cap-eyebrow">{title}</h1>
          {lead && <p className="cap-stage__lead">{lead}</p>}
        </div>
      </Stage>
      <div className="cap-about cap-tone-light">
        <AboutSpread blocks={first} {...(firstImage ? { image: firstImage } : {})} />
        {gallery.length > 0 && (
          <ul className="cap-wrap cap-about__gallery" data-count={Math.min(gallery.length, 4)}>
            {gallery.map((img) => <li key={img.url}><SiteImg image={img} ratio="4/5" sizes="(min-width: 900px) 25vw, 50vw" /></li>)}
          </ul>
        )}
        <AboutSpread blocks={second} {...(secondImage ? { image: secondImage } : {})} flipped />
        {sign && <p className="cap-wrap cap-about__sign">{sign}</p>}
      </div>
      <section className="cap-section cap-tone-dark cap-center">
        <div className="cap-wrap">
          <p className="cap-h2 cap-h2--light">Découvrir les pièces</p>
          <ArrowLink href="/shop" light>La boutique</ArrowLink>
        </div>
      </section>
    </>
  );
}

export function Contact({ site, title, blocks }: ContactProps) {
  const c = site.content.contact;
  const insta = site.content.social.instagram;
  return (
    <>
      <Stage />
      <PageHead title={title} />
      <section className="cap-section cap-section--flush cap-tone-light">
        <div className="cap-wrap cap-contact">
          <div className="cap-contact__info">
            {blocks.length > 0 && <Prose blocks={blocks} />}
            <dl className="cap-contact__list">
              {c.email && <div><dt>E-mail</dt><dd><a href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
              {c.phone && <div><dt>Téléphone</dt><dd><a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a></dd></div>}
              {c.address && <div><dt>Atelier</dt><dd>{c.address}</dd></div>}
              {insta && <div><dt>Instagram</dt><dd><a href={insta} target="_blank" rel="noopener noreferrer" className="cap-inline-icon"><InstagramIcon /><span>{instagramHandle(insta) ?? 'Instagram'}</span></a></dd></div>}
            </dl>
            {c.image && <SiteImg image={c.image} ratio="4/5" className="cap-contact__img" sizes="(min-width: 900px) 40vw, 100vw" />}
          </div>
          {c.showForm && (
            <div className="cap-contact__form">
              <h2 className="cap-eyebrow">Écrire à l’atelier</h2>
              <ContactForm />
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export function Legal({ page, disclaimer }: LegalProps) {
  return (
    <>
      <Stage />
      <PageHead title={page.title} />
      <section className="cap-section cap-tone-light">
        <div className="cap-wrap cap-legal">
          {disclaimer && <p className="cap-notice" role="note">{disclaimer}</p>}
          {page.sections.map((s, i) => (
            <section key={i} className="cap-legal__section">
              {s.title && <h2>{s.title}</h2>}
              {s.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
            </section>
          ))}
        </div>
      </section>
    </>
  );
}

export function ThankYou({ site, number }: ThankYouProps) {
  return (
    <>
    <Stage />
    <section className="cap-status cap-status--inline cap-tone-cream">
      <ClearCart />
      <div className="cap-status__inner">
        <Eyebrow>Commande {number ? `n° ${number}` : 'reçue'}</Eyebrow>
        <h1 className="cap-status__title">Merci</h1>
        <p className="cap-status__text">Votre paiement est confirmé. Vous allez recevoir un e-mail récapitulatif ; un second suivra à l’expédition. {site.name} prépare votre commande à la main, avec soin.</p>
        <ArrowLink href="/shop">Retour à la boutique</ArrowLink>
      </div>
    </section>
    </>
  );
}

export function Status({ site, kind, standalone }: StatusProps) {
  const c = site.content;
  const email = c.contact.email;
  const text = {
    soon: { eyebrow: 'Bientôt en ligne', title: c.brand.tagline ?? 'L’atelier prépare sa boutique', body: 'Le site ouvre très bientôt. Revenez nous voir.' },
    paused: { eyebrow: 'Boutique fermée temporairement', title: 'L’atelier fait une pause', body: 'La boutique en ligne rouvre bientôt. Les commandes sont suspendues en attendant.' },
    notfound: { eyebrow: 'Erreur 404', title: 'Page introuvable', body: 'Cette page n’existe pas ou plus. La pièce est peut-être partie.' },
  }[kind];
  return (
    <>
    {!standalone && <Stage />}
    <section className={`cap-status ${standalone ? 'cap-status--full' : 'cap-status--inline'} cap-tone-dark`}>
      <div className="cap-status__inner">
        {standalone && <div className="cap-status__logo"><Logo brand={c.brand} size="lg" /></div>}
        <p className="cap-eyebrow">{text.eyebrow}</p>
        <h1 className="cap-status__title">{text.title}</h1>
        <p className="cap-status__text">{text.body}</p>
        {kind === 'notfound' && <ArrowLink href="/" light>Retour à l’accueil</ArrowLink>}
        {kind !== 'notfound' && email && <p className="cap-status__contact"><a href={`mailto:${email}`}>{email}</a></p>}
        {kind !== 'notfound' && c.social.instagram && <p className="cap-status__contact"><a href={c.social.instagram} target="_blank" rel="noopener noreferrer">{instagramHandle(c.social.instagram) ?? 'Instagram'}</a></p>}
        {kind === 'notfound' && <p className="cap-status__contact"><Link href="/shop">Voir la boutique</Link></p>}
      </div>
    </section>
    </>
  );
}
