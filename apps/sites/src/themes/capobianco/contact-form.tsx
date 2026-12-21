'use client';
import { useContactForm } from '@/core/cart';

export function ContactForm() {
  const { state, error, submit } = useContactForm();
  if (state === 'sent') {
    return (
      <div className="cap-form__done" role="status">
        <p className="cap-h3">Message envoyé.</p>
        <p>Merci ! L’atelier vous répond par e-mail dès que possible.</p>
      </div>
    );
  }
  return (
    <form className="cap-form" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }} noValidate={false}>
      <div className="cap-field">
        <label htmlFor="cf-name">Nom</label>
        <input id="cf-name" name="name" type="text" autoComplete="name" required maxLength={120} />
      </div>
      <div className="cap-field">
        <label htmlFor="cf-email">E-mail</label>
        <input id="cf-email" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={200} />
      </div>
      <div className="cap-field">
        <label htmlFor="cf-message">Message</label>
        <textarea id="cf-message" name="message" rows={6} required maxLength={5000} />
      </div>
      {/* Pot de miel : invisible pour les personnes, rempli par les robots */}
      <div className="cap-hp" aria-hidden="true">
        <label htmlFor="cf-website">Site web</label>
        <input id="cf-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      {error && <p className="cap-form__error" role="alert">{error}</p>}
      <button type="submit" className="cap-btn" disabled={state === 'sending'}>{state === 'sending' ? 'Envoi…' : 'Envoyer'}</button>
      <p className="cap-form__legal">Votre message est transmis par e-mail à l’atelier ; il n’est pas conservé par le site.</p>
    </form>
  );
}
