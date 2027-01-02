// French (Canada) wording for the French pages. Prices and model names come from the database, never from here.
export const FR_COND: Record<string, string> = { 'like-new': 'Comme neuf', good: 'Bon', fair: 'Correct', broken: 'Brisé ou fissuré' };
export const frMoney = (cents: number | null) => (cents === null ? '' : `${Math.round(cents / 100).toLocaleString('fr-CA')}\u00a0$`);
export const frDate = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
/** The French pair of the questions on /faq. No price, delay or area comes from here: those stay on the English page and the database. */
export const FR_FAQ: Array<{ question: string; answer: string }> = [
  { question: 'Quand vais-je recevoir mon offre?', answer: 'L’estimateur donne un prix tout de suite. Après l’envoi de votre demande de vente, nous confirmons l’offre pendant les heures d’ouverture.' },
  { question: 'Comment suis-je payé?', answer: 'Par virement Interac, après votre acceptation de l’offre finale.' },
  { question: 'Quels appareils achetez-vous?', answer: 'Nous achetons les iPhone, les téléphones Samsung Galaxy et Google Pixel, certains autres téléphones Android, les iPad et les MacBook. Nous n’achetons pas les montres connectées ni les écouteurs pour le moment. En cas de doute, écrivez-nous.' },
  { question: 'Achetez-vous les appareils brisés ou fissurés?', answer: 'Oui. Nous achetons les appareils dans tous les états, y compris avec un écran fissuré ou qui ne fonctionnent pas tout à fait. L’offre tient compte de l’état. Un appareil dont le verrouillage d’activation est encore actif ne peut pas être acheté.' },
  { question: 'Puis-je vendre plusieurs téléphones à la fois?', answer: 'Oui. Pour plusieurs appareils, utilisez la section entreprise: vous obtenez une seule offre globale.' },
  { question: 'Comment se passe la vente pour une entreprise?', answer: 'Envoyez le formulaire de demande. Nous demandons la liste des appareils, envoyons une seule offre pour le lot, organisons la collecte, inspectons chaque appareil et envoyons un seul paiement avec un relevé.' },
  { question: 'Mes données sont-elles en sécurité?', answer: 'Chaque appareil est entièrement effacé avant d’être revendu. Nous recommandons une réinitialisation d’usine avant l’envoi, et nous l’effaçons de nouveau à son arrivée.' },
  { question: 'Que se passe-t-il si l’état de l’appareil n’est pas celui que j’ai choisi?', answer: 'Après l’inspection, nous confirmons l’offre finale. Si l’état diffère, nous envoyons d’abord une nouvelle offre. Vous l’acceptez, ou nous retournons l’appareil sans frais.' },
  { question: 'Dois-je d’abord retirer mes comptes?', answer: 'Oui. Désactivez Localiser (iPhone, iPad, Mac) ou retirez votre compte Google (Android), puis faites une réinitialisation d’usine. Un appareil dont le verrouillage d’activation est actif ne peut pas être acheté.' },
  { question: 'Achetez-vous un téléphone bloqué, perdu ou volé?', answer: 'Non. En vendant, vous confirmez que l’appareil n’est pas déclaré perdu ou volé et qu’aucun plan de paiement n’empêche sa vente. Nous vérifions l’IMEI à l’arrivée du téléphone. S’il est signalé, rien n’est payé avant que ce soit réglé. Pour trouver votre IMEI, composez *#06#, puis demandez à votre fournisseur si le téléphone est en règle.' },
  { question: 'Mon colis est-il assuré?', answer: 'Nos conditions n’incluent pas d’assurance pour le colis. L’étiquette prépayée a un numéro de suivi. Protégez bien l’appareil, demandez un reçu au transporteur et écrivez-nous si le suivi n’avance plus. Une fois l’appareil entre nos mains, nos conditions limitent ce que nous devons au montant de l’offre.' },
  { question: 'Que dois-je mettre dans la boîte?', answer: 'L’appareil, bien protégé, et le bordereau de votre page de vente. Si votre offre mentionne la boîte ou le chargeur d’origine, joignez-les. Avant d’emballer, faites une sauvegarde, retirez vos comptes, effacez l’appareil et retirez la carte SIM et toute carte mémoire.' }
];
export const FR = {
  homeTitle: 'Vendez votre téléphone, tablette ou portable usagé',
  homeLead: 'Une offre réelle en quelques secondes, une étiquette prépayée gratuite, une inspection soignée et un paiement rapide, partout au Canada.',
  steps: [
    ['Obtenez votre offre', 'Choisissez le modèle, le stockage et l’état. Le prix vient de notre grille de prix, revue chaque semaine.'],
    ['Envoyez l’appareil', 'Nous vous envoyons une étiquette prépayée par courriel. Emballez l’appareil et déposez le colis.'],
    ['Inspection et effacement', 'Une personne vérifie l’appareil et efface vos données. Si l’état diffère, vous recevez une nouvelle offre avant tout changement.'],
    ['Soyez payé', 'Vous êtes payé par virement Interac après votre acceptation de l’offre finale.']
  ] as const,
  noPrice: 'Nous n’avons pas encore de prix en ligne pour ce modèle. Écrivez-nous et une personne vous répond avec une offre.',
  devicesTitle: 'Appareils que nous achetons',
  ctaQuote: 'Obtenir mon offre (en anglais)',
  noteEnglish: 'Le formulaire d’offre et votre compte sont en anglais pour le moment. Nos prix sont les mêmes dans les deux langues.'
};
/** The footer of the French pages: the same links as the English one (Chrome.tsx). Where there is no French page the English one
 *  opens. The service area is an English setting, so the French line does not name it. */
export const FR_FOOTER: { links: ReadonlyArray<readonly [string, string]>; motion: [string, string]; line: string } = {
  links: [['Appareils que nous achetons', '/devices'], ['Appareils brisés', '/sell-broken'], ['Vente en entreprise', '/business'], ['Comment ça marche', '/fr/comment-ca-marche'], ['À propos', '/about'], ['Questions et réponses', '/fr/faq'], ['Nous joindre', '/contact'], ['Votre compte', '/account'], ['Guides', '/guides'], ['Vendre ou échanger?', '/compare'], ['Blogue', '/blog'], ['Carrières', '/careers'], ['Événements', '/events'], ['English', '/'], ['Confidentialité', '/privacy'], ['Conditions d’utilisation', '/terms'], ['Annuler une vente', '/cancellation'], ['Notes', '/notes']],
  motion: ['Arrêter les animations', 'Relancer les animations'],
  line: 'Rachat d’appareils usagés par la poste, partout au Canada.'
};
