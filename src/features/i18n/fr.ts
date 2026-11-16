// French (Canada) wording for the French pages. Prices and model names come from the database, never from here.
export const FR_COND: Record<string, string> = { 'like-new': 'Comme neuf', good: 'Bon', fair: 'Correct', broken: 'Brisé ou fissuré' };
export const frMoney = (cents: number | null) => (cents === null ? '' : `${Math.round(cents / 100).toLocaleString('fr-CA')} $`);
export const frDate = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const FR = {
  homeTitle: 'Vendez votre téléphone, tablette ou portable usagé',
  homeLead: 'Une offre réelle en quelques secondes, une étiquette prépayée gratuite, une inspection soignée et un paiement rapide, partout au Canada.',
  steps: [
    ['Obtenez votre offre', 'Choisissez le modèle, le stockage et l’état. Le prix vient de notre grille de prix, revue chaque semaine.'],
    ['Envoyez l’appareil', 'Nous vous envoyons une étiquette prépayée par courriel. Emballez l’appareil et déposez le colis.'],
    ['Inspection et effacement', 'Une personne vérifie l’appareil et efface vos données. Si l’état diffère, vous recevez une nouvelle offre avant tout changement.'],
    ['Soyez payé', 'Vous êtes payé par virement Interac dès que vous acceptez l’offre finale.']
  ] as const,
  devicesTitle: 'Appareils que nous achetons',
  ctaQuote: 'Obtenir mon offre (en anglais)',
  noteEnglish: 'Le formulaire d’offre et votre compte sont en anglais pour le moment. Nos prix sont les mêmes dans les deux langues.'
};
