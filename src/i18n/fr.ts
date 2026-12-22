// Messages en français.

import type { FeedErrorCode, Messages } from './en.ts';

const feedErrors: Record<FeedErrorCode, string> = {
  'invalid-url': "cette adresse n'est pas valide.",
  'bad-scheme': 'seules les adresses http et https sont acceptées.',
  credentials: 'les adresses contenant un identifiant ou un mot de passe ne sont pas acceptées.',
  'private-address': 'cette adresse désigne un réseau privé.',
  'too-many-redirects': 'le serveur redirige trop de fois.',
  'no-location': 'le serveur a envoyé une redirection incomplète.',
  'http-status': 'le serveur a répondu par une erreur.',
  'too-large': 'le flux est trop volumineux (plus de 5 Mo).',
  interrupted: 'le transfert a été interrompu.',
  timeout: 'le serveur a mis trop de temps à répondre.',
  connect: 'le serveur est injoignable.',
  entities: 'le document déclare des entités XML, refusées par prudence.',
  malformed: "le document n'est pas du XML bien formé.",
  'not-a-feed': "ce document n'est ni un flux Atom ni un flux RSS.",
  unexpected: 'le serveur a donné une réponse inattendue.',
  'no-feed-found': "cette page n'annonce aucun flux Atom ou RSS.",
  'several-feeds': 'cette page annonce plusieurs flux.',
  blocked: "il n'est pas disponible sur ce service.",
};

export const fr: Messages = {
  langName: 'Français',
  label: (label) => `${label} :`,

  nav: { privacy: 'Vos données', account: 'Mes abonnements', publishers: 'Éditeurs', robot: 'Le robot', legal: 'Mentions légales', terms: "Conditions d'utilisation", source: 'Code source' },
  languageSwitch: 'Langue',

  cadence: {
    daily: 'un récapitulatif par jour',
    weekly: 'un récapitulatif par semaine',
    monthly: 'un récapitulatif par mois',
  },
  weekdays: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
  onWeekday: (day) => `le ${day}`,
  atHour: (h) => `${h} h`,

  homeTitle: 'Recevoir un flux par courriel',
  homeHeading: "Les nouveautés d'un site, dans votre boîte aux lettres",
  homeIntro: (service) =>
    `Beaucoup de sites publient un flux Atom ou RSS : la liste de leurs dernières publications. ${service} vous les envoie par courriel, tous vos flux dans un seul récapitulatif. Pas de compte, pas de mot de passe, pas de publicité, pas de pistage.`,
  feedUrlLabel: 'Adresse du flux ou du site',
  feedUrlButton: 'Voir ce flux',
  home: {
    stepsHeading: 'Comment ça marche',
    steps: [
      "Collez l'adresse d'un flux, ou simplement d'un site : ses flux sont trouvés pour vous. Beaucoup de sites proposent aussi un lien « Recevoir les nouveautés par courriel ».",
      "Donnez votre adresse. Un seul récapitulatif regroupe tous les flux que vous suivez, à l'heure et le jour de votre choix.",
      'Confirmez depuis le courriel reçu. Ensuite, chaque courriel contient un lien de désabonnement en un clic.',
    ],
    promisesHeading: 'Ce sur quoi vous pouvez compter',
    promises: [
      'Pas de publicité dans les courriels.',
      'Aucun pistage : ni pixel, ni lien réécrit, ni cookie. Les courriels se lisent pareil sans images.',
      "Votre adresse ne sert qu'à ces envois, n'est jamais partagée et est effacée dès que vous arrêtez votre dernier abonnement.",
      'Un seul courriel pour tous vos flux, une partie par site, jamais un par article.',
      "Si un site arrête son flux, vous êtes prévenu au lieu d'attendre pour rien.",
    ],
    publishersHeading: 'Vous publiez un site ?',
    publishersText: (service) =>
      `Permettez à vos lecteurs de vous suivre par courriel avec un simple lien à côté de votre flux : pas de script, pas de compte, pas de liste à gérer. ${service} lit votre flux poliment, une fois quel que soit le nombre d'abonnés, et vos lecteurs reçoivent vos articles dans leur récapitulatif.`,
    publishersCta: 'Obtenir le lien ou un bouton',
    faqHeading: 'Questions',
    faq: [
      { q: "Qu'est-ce qu'un flux ?", a: "La liste des dernières publications d'un site, publiée à une adresse lisible par des programmes (Atom ou RSS). La plupart des blogs, des sites d'information et beaucoup d'organismes publics en ont un, souvent signalé par une icône orange." },
      { q: "Je ne trouve pas l'adresse du flux.", a: "Collez plutôt l'adresse du site : s'il annonce un flux, il est trouvé pour vous." },
      { q: 'Faut-il un compte ?', a: 'Non. Vos abonnements sont accessibles par un lien envoyé à votre adresse, valable 24 heures, chaque fois que vous le demandez.' },
      { q: 'Comment arrêter ?', a: "Avec le lien en bas de n'importe quel courriel, en un clic, ou depuis « Mes abonnements », où vous pouvez aussi effacer votre adresse." },
    ],
  },

  subscribeTitle: (feed) => `S'abonner à ${feed}`,
  feedLabel: 'Flux',
  siteLabel: 'Site',
  latestHeading: 'Ses dernières publications',
  noEntries: 'Ce flux ne contient aucune entrée pour le moment.',
  untitled: 'Sans titre',
  receiveHeading: 'Recevoir les prochaines par courriel',
  emailLabel: 'Votre adresse de courriel',
  cadenceLegend: 'Rythme',
  subscribeButton: 'Recevoir les nouveautés',
  subscribeNotice: (days) =>
    `Vous allez recevoir un courriel avec un lien de confirmation. Tant que vous n'aurez pas cliqué dessus, rien d'autre ne vous sera envoyé, et votre adresse sera effacée au bout de ${days} jours. Votre adresse ne sert qu'à ces envois :`,
  privacyLink: 'ce que nous en faisons',
  subscribeTerms: "En vous abonnant, vous acceptez les",
  termsLink: "conditions d'utilisation",
  digestPromise: (trialDays, free) =>
    free === null ? 'Un seul courriel regroupe les nouveautés de tous les flux que vous suivez ; vous choisissez son rythme dans « Mes abonnements ».'
      : `Un seul courriel regroupe les nouveautés de tous les flux que vous suivez : ${trialDays > 0 ? `chaque jour pendant vos ${trialDays} premiers jours, puis ` : ''}${free}, ou chaque jour avec une offre payante. Vous pouvez le changer dans « Mes abonnements ».`,
  scheduleUntil: (now, until, then) => `${now} jusqu'au ${until}, puis ${then}`,

  feedErrorTitle: 'Flux illisible',
  feedErrorHeading: 'Ce flux ne peut pas être lu',
  feedError: (code) => `Ce flux ne peut pas être lu : ${feedErrors[code] ?? feedErrors.unexpected}`,
  chooseTitle: 'Choisir un flux',
  chooseHeading: 'Cette page propose plusieurs flux',
  chooseText: 'Lequel voulez-vous recevoir par courriel ?',
  chooseUntitled: 'Flux sans titre',
  feedErrorHelp: (service) =>
    `${service} accepte les flux Atom et RSS. Vérifiez l'adresse : elle se termine souvent par .xml, /feed, /rss ou /atom.`,
  invalidFeedUrl: "L'adresse du flux n'est pas valide.",
  invalidEmail: "Cette adresse de courriel n'a pas l'air valide.",
  tooManyTitle: 'Trop de demandes',
  tooManyText: 'Réessayez dans une heure.',
  errorTitle: 'Erreur',
  errorText: "Quelque chose s'est mal passé. Réessayez dans un instant.",
  notFoundTitle: 'Page introuvable',
  notFoundText: "Cette page n'existe pas.",
  expiredTitle: 'Lien expiré',
  confirmExpiredText: "Ce lien n'est plus valable. Recommencez l'abonnement depuis le site qui vous a amené ici.",
  invalidUnsubscribeTitle: 'Lien invalide',
  invalidUnsubscribeText: "Ce lien de désinscription n'est pas valable.",
  manageExpiredText: "Ce lien n'est plus valable. Demandez-en un nouveau depuis « Mes abonnements ».",

  checkMailboxTitle: 'Vérifiez votre boîte',
  checkMailboxHeading: 'Vérifiez votre boîte aux lettres',
  checkMailboxText: "Si l'adresse est valide, un courriel de confirmation vient de partir. Ouvrez le lien qu'il contient pour confirmer l'abonnement. Pensez à regarder dans les indésirables.",
  checkMailboxNote: "Rien ne vous sera envoyé tant que vous n'aurez pas confirmé.",

  confirmTitle: 'Confirmer',
  confirmHeading: "Confirmer l'abonnement",
  confirmText: (feed, cadence) => `Vous allez recevoir les nouveautés de « ${feed} » : ${cadence}.`,
  confirmButton: 'Confirmer',
  confirmNote: "Ce bouton évite qu'un logiciel qui ouvre les liens de vos courriels (un antivirus, par exemple) ne confirme à votre place.",
  confirmedTitle: 'Abonnement confirmé',
  confirmedHeading: "C'est fait",
  confirmedText: (feed) => `Vous recevrez les prochaines nouveautés de « ${feed} ». Chaque courriel contient un lien pour se désabonner en un clic.`,
  confirmedManage: 'Pour changer de rythme ou arrêter :',
  confirmedUnsubscribe: 'se désabonner',

  unsubscribeTitle: 'Se désabonner',
  unsubscribeHeading: 'Se désabonner',
  unsubscribeText: (feed) => `Ne plus recevoir les nouveautés de « ${feed} » ?`,
  unsubscribeButton: 'Me désabonner',
  unsubscribedTitle: 'Désabonné',
  unsubscribedHeading: 'Vous êtes désabonné',
  unsubscribedText: "Vous ne recevrez plus rien pour ce flux. Si c'était votre dernier abonnement, votre adresse a été effacée.",
  unsubscribedNote: "Une erreur ? Il suffit de vous abonner à nouveau depuis le site d'origine.",

  stopDigestTitle: 'Arrêter votre récapitulatif',
  stopDigestText: (n) => `Arrêter votre récapitulatif ? Il regroupe ${n === 1 ? '1 flux' : `${n} flux`} :`,
  stopDigestButton: 'Arrêter ce récapitulatif',
  stopDigestOther: "Pour n'arrêter qu'un flux, utilisez le lien sous ce flux dans le courriel, ou :",
  stoppedDigestText: 'Vous ne recevrez plus ce récapitulatif : vos abonnements sont arrêtés et votre adresse est effacée.',

  accountTitle: 'Mes abonnements',
  accountRequestText: 'Pas de mot de passe : donnez votre adresse, vous recevrez un lien valable 24 heures qui ouvre votre espace.',
  accountRequestButton: 'Recevoir le lien',
  accountSentTitle: 'Lien envoyé',
  accountSentText: 'Si cette adresse est abonnée à au moins un flux, un lien vers votre espace vient de lui être envoyé.',
  accountAddress: (email) => `Adresse : ${email}`,
  accountNone: 'Aucun abonnement.',
  accountColFeed: 'Flux',
  accountPending: 'en attente de confirmation',
  accountStop: 'Arrêter',
  watchPlanName: 'Veille',
  accountPlan: (plan) => `Offre ${plan}`,
  accountWatchHeading: 'Filtres et pauses',
  accountWatchHint: (plan) => `Avec l'offre ${plan} : des alertes immédiates sur les mots de votre choix, des filtres par mots-clés pour chaque flux, et des pauses.`,
  accountWatchIntro: "Pour chaque flux, ne recevez que les publications qui contiennent l'un des mots à inclure, et aucun des mots à exclure. Séparez les mots ou expressions par des virgules ; majuscules et accents ne comptent pas.",
  accountIncludeLabel: "Seulement les publications avec l'un de ces mots",
  accountExcludeLabel: 'Jamais les publications avec ces mots',
  accountFiltersSave: 'Enregistrer les filtres',
  accountPauseLabel: 'Pause',
  accountPauseDays: (days) => `pendant ${days} jours`,
  accountPauseOpen: "jusqu'à ce que je reprenne",
  accountPauseNone: 'pas de pause',
  accountPauseSave: 'Appliquer',
  accountPauseNote: "Ce qui paraît pendant une pause n'est pas envoyé ensuite.",
  accountPausedUntil: (date) => `en pause jusqu'au ${date}`,
  accountPausedOpen: 'en pause',
  accountFiltered: 'filtré',
  accountResult: {
    saved: 'Enregistré.',
    limit: 'Les filtres sont possibles sur 50 flux au plus.',
  },
  accountDeleteHeading: 'Tout arrêter',
  accountDeleteText: 'Supprime tous vos abonnements et efface votre adresse. Immédiat et définitif.',
  accountDeleteButton: 'Tout arrêter et effacer mon adresse',
  accountErasedTitle: 'Adresse effacée',
  accountErasedText: 'Tous vos abonnements sont arrêtés et votre adresse est effacée.',
  accountDigestHeading: 'Votre récapitulatif',
  accountDigestNow: (schedule) => `Vous recevez ${schedule}, qui regroupe tous vos flux.`,
  accountDailyNeedsPlan: (then) => `Le récapitulatif quotidien fait partie d'une offre payante : d'ici là, vous recevez ${then}.`,
  accountHourLabel: 'Heure',
  accountDayLabel: 'Jour du récapitulatif hebdomadaire',
  accountMonthlyNote: 'Un récapitulatif mensuel arrive le premier jour de chaque mois.',
  accountDigestSave: 'Enregistrer',
  accountPlansLink: 'Voir les offres',
  accountStyleHeading: "L'aspect de vos courriels",
  accountStyleLabel: 'Style',
  accountStyleExample: 'exemple',
  mailStyles: {
    classic: 'Classique : titres et résumés',
    compact: 'Compact : les titres seuls, pour qui suit beaucoup de flux',
    large: 'Grands caractères',
    text: 'Texte brut, sans mise en forme',
  },
  dailyPlanName: 'Quotidien',

  publishersTitle: 'Éditeurs',
  publishersHeading: 'Proposer vos nouveautés par courriel',
  publishersIntro: (service) =>
    `Vos lecteurs n'ont pas tous un lecteur de flux, mais ils ont tous une boîte aux lettres. Ajoutez à côté de votre flux un lien vers ${service} : aucun script, aucun compte, rien à installer. Aucune adresse ne transite par votre site.`,
  publishersFeedLabel: 'Adresse de votre flux',
  publishersButton: 'Préparer le lien',
  publishersLinkHeading: 'Un lien',
  publishersButtonHeading: 'Ou un bouton',
  publishersLinkText: 'Recevoir les nouveautés par courriel',
  publishersTry: 'Essayer :',
  publishersReadersLabel: 'Langue de vos lecteurs',
  publishersReadersAuto: 'leur navigateur décide',
  publishersColorLabel: 'Couleur du bouton',
  publishersPreview: 'Aperçu :',
  publishersCopy: "Copiez ce code dans votre page. Il ne contient aucun script et ne charge rien : vos lecteurs ne sont pistés ni par vous ni par nous.",
  publishersButtonCode: 'Code du bouton',
  publishersTipsHeading: 'Ce que votre flux gagne à contenir',
  publishersTips: (service, minutes) => [
    "un identifiant stable par entrée (<id> en Atom, <guid> en RSS) : c'est lui qui évite les envois en double ;",
    'un lien par entrée, vers la page qui en parle ;',
    'un résumé en texte : c\'est ce qui sera lu dans le courriel ;',
    `des en-têtes ETag ou Last-Modified honorés : ${service} lit votre flux toutes les ${minutes} minutes environ, une seule fois quel que soit le nombre d'abonnés.`,
  ],

  cadenceShort: { daily: 'Quotidien', weekly: 'Hebdomadaire', monthly: 'Mensuel' },
  planNames: { free: 'Gratuite', pro: 'Pro', business: 'Business' },
  publisherSignInHeading: 'Espace éditeur',
  publisherSignInText: "Vérifiez votre domaine pour afficher votre nom et un texte d'accueil sur la page d'abonnement de vos flux, et voir combien de personnes les suivent. Pas de mot de passe : nous vous envoyons un lien.",
  publisherSignInButton: 'Recevoir un lien de connexion',
  publisherTermsLabel: "J'ai lu et j'accepte les conditions d'utilisation, y compris la partie consacrée aux éditeurs",
  publisherTermsRequired: "Acceptez les conditions d'utilisation pour ouvrir un espace éditeur.",
  publisherSentText: 'Un lien de connexion, valable 24 heures, vient de partir à cette adresse.',
  publisherTitle: 'Espace éditeur',
  publisherSignedIn: (email, plan) => `Connecté en tant que ${email} · offre ${plan}`,
  publisherProfileHeading: 'Votre profil',
  publisherNameLabel: 'Nom affiché aux lecteurs',
  publisherWelcomeLabel: "Texte d'accueil",
  publisherProfileHint: "Affiché sur la page d'abonnement de vos flux dès qu'un de vos domaines est vérifié.",
  publisherSave: 'Enregistrer',
  publisherDomainsHeading: 'Vos domaines',
  publisherDomainLabel: 'Domaine (par exemple blog.exemple.fr)',
  publisherAddDomain: 'Ajouter',
  publisherNoDomain: 'Aucun domaine pour le moment.',
  publisherVerified: (method, date) => `Vérifié par ${method === 'dns' ? 'DNS' : 'fichier'} le ${date}`,
  publisherNotVerified: 'Pas encore vérifié',
  publisherCheck: 'Vérifier',
  publisherRemove: 'Retirer',
  publisherProofIntro: (domain) => `Prouvez que vous contrôlez ${domain} de l'une de ces deux façons, puis cliquez sur « Vérifier » :`,
  publisherProofFile: 'publiez un fichier à cette adresse, contenant cette ligne :',
  publisherProofDns: 'ou ajoutez un enregistrement DNS TXT nommé',
  publisherProofDnsValue: 'avec la valeur :',
  publisherResult: {
    verified: 'Le domaine est vérifié.',
    failed: "La preuve n'a pas encore été trouvée. Une modification DNS peut mettre un moment à apparaître.",
    invalid: "Cela ne ressemble pas à un nom de domaine.",
    limit: 'Vous avez atteint le nombre maximal de domaines.',
    'webhook-invalid': "Ce n'est pas une adresse https.",
    'logo-saved': 'Le logo est enregistré.',
    'logo-removed': 'Le logo est retiré.',
    'logo-domain': "Le logo doit se trouver sur l'un de vos domaines vérifiés.",
    'logo-invalid': "Cette adresse ne donne pas une image PNG, JPEG ou WebP de 100 Ko au plus.",
    saved: 'Enregistré.',
  },
  publisherFeedsHeading: 'Vos flux',
  publisherNoFeeds: "Aucun flux de vos domaines vérifiés n'est encore suivi.",
  publisherColFeed: 'Flux',
  publisherColTotal: 'Total',
  publisherFewer: (n) => `moins de ${n}`,
  publisherCountsNote: (n) => `Seuls les abonnements confirmés sont comptés. Les nombres inférieurs à ${n} ne sont pas affichés : personne ne peut deviner qui s'est abonné.`,
  publisherDeleteHeading: "Supprimer l'espace éditeur",
  publisherDeleteText: 'Efface votre adresse, votre profil et vos domaines. Vos lecteurs gardent leurs abonnements.',
  publisherDeleteButton: 'Supprimer mon espace éditeur',
  publisherDeletedTitle: 'Espace éditeur supprimé',
  publisherDeletedText: 'Votre adresse, votre profil et vos domaines sont effacés. Vos lecteurs gardent leurs abonnements.',
  publisherExpiredText: "Ce lien n'est plus valable. Demandez-en un nouveau depuis la page Éditeurs.",
  publisherPlanUntil: (date) => `jusqu'au ${date}`,
  publisherProHint: (plan) => `Avec l'offre ${plan} : votre logo sur la page d'abonnement, votre identité dans les courriels, votre mot d'accueil dans le courriel de confirmation, et les confirmations et départs semaine par semaine.`,
  publisherLogoHeading: 'Logo',
  publisherLogoLabel: 'Adresse de votre logo',
  publisherLogoHint: (kb) => `Une image PNG, JPEG ou WebP de ${kb} Ko au plus, sur l'un de vos domaines vérifiés. Elle est copiée ici : les navigateurs des lecteurs ne la chargent jamais depuis votre site. Videz le champ pour la retirer.`,
  publisherLogoSave: 'Enregistrer le logo',
  publisherMailHeading: 'Votre identité dans les courriels',
  publisherMailIntro: "Votre rubrique dans les récapitulatifs de vos lecteurs et le courriel de confirmation portent votre logo, votre couleur et votre police. Le reste du récapitulatif appartient au lecteur : il suit aussi d'autres sites.",
  publisherMailColor: 'Couleur',
  publisherMailFont: 'Police',
  mailFonts: {
    serif: 'Avec empattements (Georgia)',
    sans: 'Sans empattement (Helvetica, Arial)',
    humanist: 'Arrondie (Trebuchet, Verdana)',
    mono: 'Machine à écrire (Courier)',
  },
  publisherMailTagline: 'Une ligne sous votre nom (facultatif)',
  publisherMailLogo: (kb) => `Votre logo est placé dans le courriel lui-même, jamais chargé depuis un serveur. Il doit pour cela être une image PNG ou JPEG de ${kb} Ko au plus.`,
  publisherMailSeeDigest: 'Voir un récapitulatif',
  publisherMailSeeConfirmation: 'Voir le courriel de confirmation',
  publisherGrowthHeading: 'Semaine par semaine',
  publisherGrowthIntro: (n) => `Abonnements confirmés et lecteurs partis, par semaine, pour chaque flux suivi par au moins ${n} personnes.`,
  publisherGrowthNone: (n) => `Rien à montrer pour l'instant : un flux apparaît ici dès qu'au moins ${n} personnes le suivent.`,
  publisherColWeek: 'Semaine du',
  publisherColConfirmed: 'Confirmés',
  publisherColStopped: 'Partis',
  logoAlt: (name) => `Logo de ${name}`,
  publishedBy: (name) => `Publié par ${name}`,
  verifiedDomain: (domain) => `domaine vérifié ${domain}`,

  newsTitle: 'Actualités',
  newsFollow: 'Suivre ces actualités :',
  newsByEmail: 'par courriel',
  newsFeed: 'flux Atom',
  robotTitle: 'Le robot',
  robotHeading: 'Le robot qui lit vos flux',
  robotIntro: (service) =>
    `${service} lit des flux Atom et RSS pour envoyer leurs nouveautés par courriel aux personnes qui l'ont demandé. Il se présente avec l'en-tête :`,
  robotPoints: (min, max) => [
    `Chaque flux est lu une seule fois par passage, quel que soit le nombre d'abonnés, toutes les ${min} à ${max} minutes.`,
    'Il envoie If-None-Match et If-Modified-Since, respecte Cache-Control: max-age et Retry-After, et espace ses visites quand le serveur répond mal.',
    "Il ne lit que les flux auxquels quelqu'un est abonné, et oublie ceux que plus personne ne suit.",
    'Si votre flux annonce un concentrateur WebSub (<link rel="hub">), il s\'y abonne : il lit votre flux dans la minute qui suit une notification, et seulement toutes les 6 heures sinon.',
  ],
  robotContact: "Pour toute question ou pour demander l'arrêt :",

  legalTitle: 'Mentions légales',
  legalSections: (p) => [
    {
      heading: 'Éditeur du site',
      items: [
        p.company ? `${p.company}, société par actions simplifiée${p.capital ? ` au capital de ${p.capital}` : ''}` : '',
        p.address ? `Siège : ${p.address}` : '',
        p.registration ? `RCS : ${p.registration}` : '',
        p.siret ? `SIRET : ${p.siret}` : '',
        p.vat ? `TVA intracommunautaire : ${p.vat}` : '',
        `Contact : ${p.contact}`,
        p.director ? `Directeur de la publication : ${p.director}` : '',
      ].filter(Boolean),
    },
    {
      heading: 'Hébergeur',
      items: [p.hostName, p.hostAddress, p.hostPhone ? `Téléphone : ${p.hostPhone}` : ''].filter(Boolean),
    },
    {
      heading: 'Données personnelles',
      paragraphs: ['Ce que le service collecte, pourquoi, combien de temps, et vos droits : voir « Vos données ».'],
    },
    {
      heading: 'Code source',
      paragraphs: [`${p.service} est un logiciel libre, sous licence GNU Affero General Public License, version 3 ou ultérieure. Son code source est disponible à l'adresse ${p.sourceUrl}.`],
    },
    {
      heading: 'Droit applicable',
      paragraphs: ["Les présentes mentions légales sont soumises au droit français. En cas de litige, et après tentative de résolution amiable, les tribunaux français sont seuls compétents."],
    },
  ],

  termsTitle: "Conditions d'utilisation",
  termsUpdated: (date) => `Dernière mise à jour : ${date}.`,
  termsSections: (p) => [
    {
      heading: 'Le service',
      paragraphs: [
        `${p.service} envoie par courriel les nouveautés de flux Atom et RSS aux personnes qui les demandent. Il est exploité par ${p.operator} (voir les mentions légales). Recevoir les nouveautés est gratuit.`,
        "Utiliser le service vaut acceptation de ces conditions. Si vous ne les acceptez pas, ne l'utilisez pas.",
      ],
    },
    {
      heading: "S'abonner",
      items: [
        "N'abonnez que des adresses qui sont les vôtres ou que vous êtes autorisé à utiliser. Chaque abonnement doit être confirmé depuis l'adresse elle-même.",
        "Vous pouvez à tout moment changer le rythme de votre récapitulatif, arrêter un flux ou effacer votre adresse : depuis n'importe quel courriel, ou depuis « Mes abonnements ».",
        "N'utilisez pas le service pour envoyer des demandes en masse, inonder une adresse ou contourner ses limites. Les demandes qui ressemblent à un abus peuvent être refusées et leur auteur bloqué.",
      ],
    },
    {
      heading: 'Contenus',
      paragraphs: [
        `Les flux appartiennent à leurs éditeurs. ${p.service} reprend leurs titres, résumés et liens tels quels, sans les vérifier ni les modifier, et n'en est pas responsable, pas plus que des sites vers lesquels ils mènent.`,
        `Pour signaler un contenu illicite, écrivez à ${p.contact} : le flux peut être suspendu pour tous.`,
      ],
    },
    {
      heading: 'Éditeurs',
      paragraphs: ['Ces points concernent quiconque ouvre un espace éditeur.'],
      items: [
        "Ne vérifiez que des domaines que vous contrôlez ou que vous êtes autorisé à représenter. Le domaine revient à qui l'a prouvé en dernier ; une preuve qui disparaît est perdue.",
        "Le nom et le texte d'accueil montrés aux lecteurs doivent être exacts et licites, ne pas usurper l'identité de quiconque ni faire de publicité pour des tiers. Ils peuvent être retirés sinon.",
        "Les nombres d'abonnés sont donnés à titre indicatif, tels quels ; ceux inférieurs à cinq ne sont pas affichés. Vous ne voyez jamais les adresses des abonnés et ne devez pas chercher à les identifier.",
        "Vous pouvez supprimer votre espace éditeur à tout moment. Un espace qui ne vérifie aucun domaine est supprimé après 30 jours.",
        "Si des offres payantes sont proposées, leur prix et leurs conditions sont indiqués avant toute souscription.",
      ],
    },
    {
      heading: 'Disponibilité',
      paragraphs: [
        "Le service est fourni en l'état. Il fait de son mieux pour livrer chaque nouveauté une fois et à temps, sans pouvoir le garantir : un flux peut être indisponible, un courriel retardé ou filtré par la messagerie du destinataire.",
        "Le service peut évoluer ou s'arrêter. S'il s'arrête, abonnés et éditeurs en sont prévenus par courriel à l'avance lorsque c'est possible.",
      ],
    },
    {
      heading: 'Données personnelles',
      paragraphs: ['Ce qui est collecté, pourquoi, combien de temps, et vos droits : voir « Vos données ».'],
    },
    {
      heading: 'Évolution de ces conditions',
      paragraphs: ["Ces conditions peuvent évoluer. La date ci-dessus indique la dernière version. Les éditeurs acceptent la version en vigueur à chaque demande de lien de connexion ; les changements importants sont annoncés par courriel."],
    },
    {
      heading: 'Droit applicable',
      paragraphs: [`Ces conditions sont régies par le droit du pays où ${p.operator} est établi (voir les mentions légales). Questions : ${p.contact}.`],
    },
  ],

  privacyTitle: 'Vos données',
  privacySections: (p) => [
    { heading: 'Qui est responsable', paragraphs: [`${p.operator}, que vous pouvez joindre à ${p.contact}.`] },
    {
      heading: 'Ce qui est collecté',
      paragraphs: [
        "Votre adresse de courriel, et rien d'autre : ni nom, ni mot de passe, ni cookie, ni pistage des ouvertures ou des clics.",
        "Nous gardons aussi la liste des flux auxquels vous êtes abonné, le rythme choisi, votre langue et les dates d'abonnement et de confirmation.",
      ],
    },
    {
      heading: 'Pourquoi',
      paragraphs: [
        'Uniquement pour vous envoyer les nouveautés des flux que vous avez demandés, et les courriels nécessaires au service (confirmation, lien vers vos abonnements).',
        'Base légale : votre consentement, donné par la double confirmation, que vous retirez à tout moment en vous désabonnant.',
      ],
    },
    {
      heading: 'Qui la voit',
      paragraphs: [
        `Personne d'autre que l'exploitant et ses sous-traitants (${p.processors}), qui n'agissent que pour son compte.`,
        "Les éditeurs des flux ne voient que le nombre de leurs abonnés, jamais les adresses. Aucune adresse n'est vendue, louée ni partagée. Aucune publicité dans les courriels.",
      ],
    },
    {
      heading: 'Combien de temps',
      items: [
        `Sans confirmation, l'adresse est effacée au bout de ${p.pendingDays} jours.`,
        'À la désinscription du dernier flux, elle est effacée immédiatement.',
        `Si les courriels ne peuvent plus être remis (adresse inexistante), les envois sont suspendus et l'adresse est effacée au bout de ${p.suspendedDays} jours.`,
        'Si vous signalez un envoi comme indésirable, l\'adresse est effacée ; seule une empreinte chiffrée est gardée pour ne plus jamais vous écrire.',
      ],
    },
    {
      heading: 'Vos droits',
      paragraphs: [
        `Vous pouvez à tout moment voir vos abonnements, en changer le rythme, les arrêter et effacer votre adresse depuis « Mes abonnements », ou en écrivant à ${p.contact} pour tout autre droit (accès, rectification, opposition).`,
        'Vous pouvez aussi saisir la CNIL (cnil.fr).',
      ],
    },
    {
      heading: 'Journaux techniques',
      paragraphs: ["Pour limiter les abus, le nombre de demandes par adresse IP et par adresse de courriel est compté sous forme d'empreintes, effacées au bout de deux jours."],
    },
  ],

  mail: {
    via: (feed, service) => `${feed} via ${service}`,
    footerWhy: (feed, url) => `Vous recevez ce courriel parce que cette adresse est abonnée aux nouveautés de « ${feed} » (${url}).`,
    footerWhyShort: (feed) => `Vous recevez ce courriel parce que cette adresse est abonnée aux nouveautés de « ${feed} ».`,
    footerUnsubscribe: 'Se désabonner en un clic',
    footerManage: 'Gérer vos abonnements',
    footerNoTracking: (service) => `${service} ne suit ni l'ouverture de ses courriels ni les clics sur leurs liens.`,
    digestHeading: { daily: 'Les nouveautés du jour', weekly: 'Les nouveautés de la semaine', monthly: 'Les nouveautés du mois' },
    count: (n) => (n === 1 ? '1 nouveauté' : `${n} nouveautés`),
    removedSubject: (feed) => `« ${feed} » n'est plus disponible`,
    removedBody: (p) => `Bonjour,

Le flux « ${p.feed} » (${p.url}) a été retiré de ${p.service}.
Votre abonnement à ce flux a pris fin. Si c'était votre seul abonnement, votre adresse a été
effacée. Vous n'avez rien à faire.

Questions : ${p.contact}

--
${p.service}`,
    deadSubject: (feed) => `« ${feed} » ne répond plus`,
    deadBody: (p) => [
      `Bonjour,`,
      `Le flux « ${p.feed} » (${p.url}) ne répond plus depuis le ${p.since} : son site l'a peut-être déplacé ou fermé. Vous ne recevrez pas ses nouveautés tant qu'il restera muet.`,
      `Il est encore vérifié une fois par jour. S'il revient, vos envois reprennent d'eux-mêmes. Sinon, cet abonnement prend fin le ${p.until} et, si c'était le dernier, votre adresse est effacée. Vous n'avez rien à faire.`,
      `Si le site publie désormais son flux à une autre adresse, abonnez-vous à la nouvelle depuis le site.`,
    ],
    mergedSubject: (kind, n, feeds) =>
      `Votre récapitulatif ${({ daily: 'du jour', weekly: 'de la semaine', monthly: 'du mois' } as const)[kind]} : ${n === 1 ? '1 nouveauté' : `${n} nouveautés`} de ${feeds} flux`,
    mergedUnsubscribeFeed: 'Se désabonner de ce flux',
    mergedWhy: (feeds, kind) => `Vous recevez ce récapitulatif ${({ daily: 'quotidien', weekly: 'hebdomadaire', monthly: 'mensuel' } as const)[kind]} parce que cette adresse est abonnée à ces ${feeds} flux.`,
    mergedStop: 'Arrêter ce récapitulatif (tous ces flux)',
    moreOn: (n, host) => `${n === 1 ? '1 autre' : `${n} autres`} sur ${host}`,
    trialEnds: (date, then) => `Vos récapitulatifs quotidiens gratuits s'arrêtent le ${date} ; ensuite, vous recevrez ${then}.`,
    dailyNeedsPlan: (then) => `Vous avez demandé un récapitulatif quotidien : il fait partie d'une offre payante, vous recevez donc ${then}.`,
    keepDaily: 'Recevoir un récapitulatif par jour',
    ceilingSubject: (service) => `Votre offre ${service} et votre nombre d'abonnés`,
    ceilingBody: (p) => `Bonjour,

Vos flux comptent maintenant ${p.subscribers} abonnés. Votre offre ${p.plan} offre un récapitulatif
quotidien à vos ${p.ceiling} premiers abonnés ; les autres reçoivent désormais vos nouveautés au
rythme de leur propre offre (un récapitulatif par semaine pour la plupart). Tous reçoivent
toujours chaque nouveauté.

Pour offrir un récapitulatif quotidien à tous vos abonnés, écrivez à ${p.contact}.

--
${p.service}`,
    welcomeFrom: (name) => `Un mot de ${name} :`,
    confirmSubject: (host) => `Confirmez votre abonnement aux nouveautés de ${host}`,
    confirmBody: (p) => `Bonjour,

Quelqu'un — vous, sans doute — a demandé à recevoir par courriel les nouveautés de :

  ${p.feed}
  ${p.url}${p.welcome}

Rythme choisi : ${p.cadence}.

Pour confirmer, ouvrez ce lien puis cliquez sur « Confirmer » :

  ${p.link}

Si vous n'avez rien demandé, ne faites rien : aucun autre courriel ne vous sera envoyé,
et votre adresse sera effacée dans ${p.days} jours.

--
${p.service} — ${p.baseUrl}
Contact : ${p.contact}`,
    alreadySubject: (host) => `Vous êtes déjà abonné aux nouveautés de ${host}`,
    alreadyBody: (p) => `Bonjour,

Une nouvelle demande d'abonnement aux nouveautés de « ${p.feed} » a été faite
pour cette adresse, qui y est déjà abonnée. Rien n'a changé.

Pour changer de rythme ou vous désabonner : ${p.manage}

--
${p.service} — ${p.baseUrl}`,
    publisherSubject: (service) => `Votre espace éditeur — ${service}`,
    publisherBody: (p) => `Bonjour,

Voici le lien vers votre espace éditeur sur ${p.service}. Il est valable 24 heures :

  ${p.link}

Si vous n'avez rien demandé, ignorez ce courriel : rien n'a été créé.

-- 
${p.service} — ${p.baseUrl}`,
    manageSubject: (service) => `Votre lien d'accès — ${service}`,
    manageBody: (p) => `Bonjour,

Voici le lien vers votre espace abonné. Il est valable 24 heures :

  ${p.link}

Vous y verrez vos abonnements, pourrez changer leur rythme ou tout arrêter.
Si vous n'avez rien demandé, ignorez ce courriel.

--
${p.service} — ${p.baseUrl}`,
  },
  // Plusieurs flux à la fois, OPML, alertes, partage
  join: {
    manyTitle: 'Suivre plusieurs flux',
    manyHeading: (n) => `Suivre ces ${n} flux par courriel`,
    manyIntro: 'Une adresse, une confirmation. Décochez ce que vous ne voulez pas.',
    manyLegend: 'Flux',
    manyUnavailable: 'illisible pour le moment',
    manyNone: "Aucun de ces flux n'est lisible pour le moment.",
    confirmManyText: (n, cadence) => `Vous allez recevoir les nouveautés de ${n === 1 ? 'ce flux' : `ces ${n} flux`} : ${cadence}.`,
    confirmedManyText: (n) => `Vous recevrez les prochaines nouveautés de ${n === 1 ? 'ce flux' : `ces ${n} flux`}. Chaque courriel contient un lien de désabonnement en un clic.`,
    confirmSubject: (n) => `Confirmez votre abonnement à ${n} flux`,
    confirmBody: (p) => `Bonjour,

Quelqu'un — vous, sans doute — a demandé à recevoir par courriel les nouveautés de :

${p.feeds}
${p.failed ? `\nCeux-ci sont illisibles et sont laissés de côté :\n\n${p.failed}\n` : ''}
Rythme : ${p.cadence}, en un seul courriel.

Pour tout confirmer, ouvrez ce lien puis cliquez sur « Confirmer » :

  ${p.link}

Si vous n'avez rien demandé, ne faites rien : aucun autre courriel ne vous sera envoyé,
et votre adresse sera effacée dans ${p.days} jours.

--
${p.service} — ${p.baseUrl}
Contact : ${p.contact}`,
    importTitle: 'Importer vos flux',
    importIntro: 'Votre lecteur de flux sait exporter ses abonnements dans un fichier OPML (cherchez « Exporter » dans ses réglages). Donnez ce fichier ici : tous ses flux vous parviendront dans un seul courriel.',
    importFile: 'Fichier OPML',
    importButton: 'Importer',
    importInvalid: "Ce fichier n'est pas un fichier OPML, ou il ne contient aucun flux.",
    importDone: (p) => `${p.added <= 1 ? `${p.added} flux ajouté` : `${p.added} flux ajoutés`}${p.already ? `, ${p.already} déjà suivi${p.already > 1 ? 's' : ''}` : ''}.`,
    importOver: (n, max) => `${n} flux laissé${n > 1 ? 's' : ''} de côté : une adresse peut suivre ${max} flux.`,
    importFailed: "Ceux-ci n'ont pas pu être lus :",
    importRunning: 'La lecture des flux est en cours et prend quelques minutes. Ils apparaîtront dans « Mes abonnements ».',
    moveHeading: 'Vos flux, ailleurs',
    exportLink: 'Télécharger mes flux (OPML)',
    moveText: 'Un fichier OPML fonctionne dans tous les lecteurs de flux.',
    alertsHeading: 'Alertes',
    alertsIntro: (max) => `Un article qui contient l'un de ces mots, dans n'importe lequel de vos flux, vous est envoyé aussitôt, sans attendre votre récapitulatif. Au plus ${max} alertes par jour.`,
    alertsLabel: 'Mots ou expressions, séparés par des virgules',
    alertsSave: 'Enregistrer les alertes',
    alertHeading: (words) => `Nouveau : ${words}`,
    alertSubject: (words, title) => `Alerte (${words}) : ${title}`,
    alertWhy: "Vous recevez cette alerte parce que vous avez demandé à être prévenu dès que ces mots apparaissent dans vos flux. Ces articles ne seront pas répétés dans votre récapitulatif.",
    alertStop: 'Arrêter les alertes',
    alertStopText: 'Arrêter les alertes ? Votre récapitulatif continue.',
    alertStopped: 'Les alertes sont arrêtées. Votre récapitulatif continue.',
    formHeading: 'Ou un formulaire',
    formText: "Vos lecteurs saisissent leur adresse sur votre site. Elle nous parvient directement, sans passer par votre site, et ils confirment par courriel. Le formulaire prend l'aspect de votre page.",
    othersLabel: "D'autres flux pour le même lien, un par ligne (facultatif)",
    formPrivacy: 'Ce que nous faisons de votre adresse',
    shareTitle: "Suivre n'importe quel site d'un geste",
    shareIntro: (service) => `Sur n'importe quelle page web, un geste suffit : ${service} trouve les flux de la page et vous choisissez.`,
    shareBookmarkHeading: 'Sur un ordinateur : un favori',
    shareBookmarkText: 'Glissez ce lien dans votre barre de favoris. Sur une page qui vous plaît, cliquez dessus.',
    shareBookmarkLabel: (service) => `Suivre avec ${service}`,
    sharePhoneHeading: 'Sur un téléphone Android : le menu Partager',
    sharePhoneSteps: (service) => [
      'Ouvrez ce site dans Chrome.',
      "Dans le menu, choisissez « Ajouter à l'écran d'accueil », puis « Installer ».",
      `Sur une page qui vous plaît, ou dans une autre application, choisissez « Partager », puis ${service}.`,
    ],
    shareNote: "Sur un iPhone, un site ne peut pas apparaître dans le menu Partager : copiez l'adresse de la page et collez-la ici.",
    shareNothing: "Ce qui a été partagé ne contient pas d'adresse web.",
  },
  // Recherche, API des éditeurs
  search: {
    heading: 'Chercher dans vos flux',
    label: 'Mots à trouver dans les titres et les résumés',
    button: 'Chercher',
    none: 'Rien trouvé dans les flux que vous suivez.',
    more: (n) => `Seuls les ${n} plus récents sont affichés : ajoutez un mot pour préciser.`,
  },
  api: {
    heading: 'API et webhooks',
    intro: 'Lisez vos chiffres et proposez des abonnements depuis vos propres logiciels ; votre serveur est prévenu de ce qui se passe dans vos flux.',
    docs: 'Documentation (en anglais)',
    keyNone: "Pas encore de clé d'API.",
    keyCurrent: (hint) => `Votre clé d'API se termine par ${hint}.`,
    keyCreate: 'Créer une clé',
    keyReplace: "Remplacer la clé (l'actuelle cesse de fonctionner)",
    keyRevoke: 'Supprimer la clé',
    keyNew: "Votre nouvelle clé d'API",
    keyOnce: 'Copiez-la maintenant : elle ne sera plus affichée. Gardez-la sur votre serveur, jamais dans une page web.',
    webhookLabel: 'Adresse à laquelle envoyer vos webhooks (vide : aucune)',
    secret: 'Secret qui les signe :',
    test: 'Envoyer un essai',
    delivered: 'reçu',
    waiting: (error) => (error ? `en attente d'un nouvel essai (${error})` : 'en attente'),
    failed: (error) => `abandonné (${error})`,
  },
  // Synthèses et questions par IA, facultatives (src/ai/)
  ai: {
    languageName: 'French',
    planNames: { focus: 'Focus', questions: 'Focus + Questions' },
    heading: 'Votre synthèse',
    intro: (n) => `Dites ce qui compte pour vous, avec vos mots (${n} sujets au plus). Votre récapitulatif commencera par ce qu'il y a de nouveau à ce propos dans vos flux, chaque point renvoyant à sa source.`,
    focusLabel: (i) => `Sujet ${i}`,
    focusExample: "Par exemple : l'eau et les travaux publics près de chez nous",
    consent: "J'accepte que ce que j'écris ici et les articles de mes flux soient envoyés à Anthropic, une société des États-Unis, pour rédiger mes synthèses et mes réponses. Mon adresse n'est jamais envoyée.",
    save: 'Enregistrer',
    withdraw: 'Pour arrêter, décochez la case et enregistrez : ce que vous avez écrit est effacé.',
    briefingHeading: 'Votre synthèse',
    briefingNothing: 'Rien de nouveau cette fois.',
    briefingNote: "Rédigé par une IA à partir des articles ci-dessous. Elle peut se tromper : les liens mènent aux sources.",
    briefingReport: 'Signaler une erreur',
    reportText: "Nous signaler que votre dernière synthèse contenait une erreur ? Rien d'autre n'est envoyé.",
    reported: "Merci. C'est compté, et cela nous aide à décider de ce qu'il faut améliorer.",
    questionHeading: 'Interroger vos flux',
    questionLabel: (days) => `Une question sur ce que vos flux ont publié ces ${days} derniers jours`,
    questionButton: 'Demander',
    questionLeft: (n) => (n <= 1 ? `Il vous reste ${n} question ce mois-ci.` : `Il vous reste ${n} questions ce mois-ci.`),
    questionNote: "La réponse prend quelques secondes. Ni la question ni la réponse ne sont conservées.",
    answerNote: 'Rédigé par une IA à partir des articles listés. Elle peut se tromper : vérifiez les sources.',
    answerSources: 'Sources',
    answerNothing: "Vos flux n'en disent rien. Essayez avec d'autres mots.",
    answerQuota: 'Vous avez utilisé toutes vos questions de ce mois.',
    answerFailed: "Aucune réponse n'a pu être donnée cette fois. Cette question ne compte pas : réessayez plus tard.",
    optoutHeading: 'Synthèses par IA',
    optoutText: "Certains lecteurs reçoivent une courte synthèse rédigée par une IA à partir des flux qu'ils suivent. Elle ne cite rien longuement, et chaque point renvoie à votre site.",
    optoutLabel: 'Ne pas utiliser mes flux pour cela',
    privacy: (p) => ({
      heading: 'Synthèses et questions par IA',
      paragraphs: [
        "Seulement pour les lecteurs qui ont choisi une offre qui les comprend et donné leur accord dans « Mes abonnements » : ce qu'ils ont écrit (sujets à suivre, questions) et des articles des flux qu'ils suivent sont envoyés à Anthropic, aux États-Unis, qui les traite pour notre compte afin de rédiger la synthèse ou la réponse. Leur adresse électronique n'est jamais envoyée.",
        "Les sujets sont conservés jusqu'à ce qu'ils soient modifiés ou que l'accord soit retiré, sur la même page, à tout moment. Les questions et les réponses ne sont pas conservées, seulement leur nombre dans le mois.",
        `Aucune décision concernant une personne n'est prise par ces moyens. Questions : ${p.contact}.`,
      ],
    }),
  },
  // Made-up feeds for the example emails (src/web/preview.ts)
  mailSample: [
    {
      title: 'Le Petit Jardin',
      items: [
        { title: 'Que semer dès la première semaine douce ?', summary: 'Les pois, les épinards et les fèves vont directement en pleine terre. Les tomates attendront encore un peu, même si le soleil donne envie.' },
        { title: 'Une mare dans un vieux lavabo', summary: "Quarante litres d'eau, trois plantes, et la première grenouille est arrivée en moins d'un mois." },
      ],
    },
    {
      title: 'Mairie de Saint-Exemple',
      items: [
        { title: 'Bibliothèque : nouveaux horaires', summary: "La bibliothèque ouvre désormais le mercredi soir jusqu'à 20 heures et ferme le lundi matin." },
        { title: "Travaux rue de la Gare jusqu'à vendredi", summary: 'Circulation alternée entre la boulangerie et la poste. Les bus passent normalement.' },
      ],
    },
  ],
};
