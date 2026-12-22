// Mensajes en español (internacional neutro, tratamiento de usted).

import type { FeedErrorCode, Messages } from './en.ts';
import type { Cadence } from '../model.ts';

const feedErrors: Record<FeedErrorCode, string> = {
  'invalid-url': 'esta dirección no es válida.',
  'bad-scheme': 'solo se aceptan direcciones http y https.',
  credentials: 'no se aceptan direcciones que contengan un nombre de usuario o una contraseña.',
  'private-address': 'esta dirección apunta a una red privada.',
  'too-many-redirects': 'el servidor redirige demasiadas veces.',
  'no-location': 'el servidor envió una redirección incompleta.',
  'http-status': 'el servidor respondió con un error.',
  'too-large': 'la fuente es demasiado grande (más de 5 MB).',
  interrupted: 'la transferencia se interrumpió.',
  timeout: 'el servidor tardó demasiado en responder.',
  connect: 'no se pudo contactar con el servidor.',
  entities: 'el documento declara entidades XML, que se rechazan por seguridad.',
  malformed: 'el documento no es XML bien formado.',
  'not-a-feed': 'este documento no es una fuente Atom ni RSS.',
  unexpected: 'el servidor dio una respuesta inesperada.',
  'no-feed-found': 'esta página no anuncia ninguna fuente Atom o RSS.',
  'several-feeds': 'esta página anuncia varias fuentes.',
  blocked: 'no está disponible en este servicio.',
};

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const days = (n: number) => plural(n, 'día', 'días');
const updates = (n: number) => plural(n, 'novedad', 'novedades');
const feedsCount = (n: number) => plural(n, 'fuente', 'fuentes');
const kindAdj = (kind: Cadence) => ({ daily: 'diario', weekly: 'semanal', monthly: 'mensual' })[kind];

export const es: Messages = {
  langName: 'Español',
  label: (label) => `${label}:`,

  nav: { privacy: 'Sus datos', account: 'Mis suscripciones', publishers: 'Editores', robot: 'El robot', legal: 'Aviso legal', terms: 'Condiciones de uso', source: 'Código fuente' },
  languageSwitch: 'Idioma',

  cadence: {
    daily: 'un resumen diario',
    weekly: 'un resumen semanal',
    monthly: 'un resumen mensual',
  },
  weekdays: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
  onWeekday: (day) => `los ${day}`,
  atHour: (h) => `${h}:00`,

  homeTitle: 'Recibir una fuente por correo electrónico',
  homeHeading: 'Las novedades de un sitio web, en su bandeja de entrada',
  homeIntro: (service) =>
    `Muchos sitios web publican una fuente Atom o RSS: la lista de sus últimas publicaciones. ${service} se las envía por correo electrónico, todas sus fuentes en un solo resumen. Sin cuenta, sin contraseña, sin publicidad, sin seguimiento.`,
  feedUrlLabel: 'Dirección de la fuente o del sitio web',
  feedUrlButton: 'Ver esta fuente',
  home: {
    stepsHeading: 'Cómo funciona',
    steps: [
      'Pegue la dirección de una fuente, o simplemente la de un sitio web: sus fuentes se encuentran por usted. Muchos sitios también ofrecen un enlace "Recibir las novedades por correo electrónico".',
      'Escriba su dirección de correo electrónico. Un solo resumen reúne todas las fuentes que sigue, a la hora y el día que elija.',
      'Confirme desde el correo que reciba. A partir de entonces, cada correo incluye un enlace para darse de baja con un clic.',
    ],
    promisesHeading: 'Con qué puede contar',
    promises: [
      'Sin publicidad en los correos.',
      'Sin seguimiento: ni píxeles, ni enlaces reescritos, ni cookies. Los correos se leen igual sin imágenes.',
      'Su dirección solo se usa para estos correos, nunca se comparte y se borra en cuanto cancela su última suscripción.',
      'Un solo correo para todas sus fuentes, con una sección por sitio, nunca uno por publicación.',
      'Si un sitio deja de publicar su fuente, se le avisa, en lugar de dejarle esperando.',
    ],
    publishersHeading: '¿Publica un sitio web?',
    publishersText: (service) =>
      `Permita que sus lectores le sigan por correo electrónico con un solo enlace junto a su fuente: sin scripts, sin cuentas, sin listas que gestionar. ${service} lee su fuente con moderación, una sola vez sea cual sea el número de suscriptores, y sus lectores reciben sus publicaciones en su resumen.`,
    publishersCta: 'Obtener el enlace o un botón',
    faqHeading: 'Preguntas',
    faq: [
      { q: '¿Qué es una fuente?', a: 'Una lista de las últimas publicaciones de un sitio web, publicada en una dirección que los programas pueden leer (Atom o RSS). La mayoría de los blogs, los sitios de noticias y muchos organismos públicos tienen una, a menudo señalada con un icono naranja.' },
      { q: 'No encuentro la dirección de la fuente.', a: 'Pegue en su lugar la dirección del sitio web: si el sitio anuncia una fuente, se encuentra por usted.' },
      { q: '¿Necesito una cuenta?', a: 'No. Accede a sus suscripciones mediante un enlace enviado a su dirección, válido durante 24 horas, cada vez que lo solicite.' },
      { q: '¿Cómo me doy de baja?', a: 'Con el enlace al pie de cualquier correo, con un clic, o desde "Mis suscripciones", donde también puede borrar su dirección.' },
    ],
  },

  subscribeTitle: (feed) => `Suscribirse a ${feed}`,
  feedLabel: 'Fuente',
  siteLabel: 'Sitio web',
  latestHeading: 'Últimas publicaciones',
  noEntries: 'Esta fuente aún no tiene publicaciones.',
  untitled: 'Sin título',
  receiveHeading: 'Recibir las próximas por correo electrónico',
  emailLabel: 'Su dirección de correo electrónico',
  cadenceLegend: 'Frecuencia',
  subscribeButton: 'Recibir las novedades',
  subscribeNotice: (n) =>
    `Le enviaremos un correo con un enlace de confirmación. Hasta que haga clic en él, no se le enviará nada más, y su dirección se borrará al cabo de ${days(n)}. Su dirección solo se usa para estos correos:`,
  privacyLink: 'lo que hacemos con ella',
  subscribeTerms: 'Al suscribirse, acepta las',
  termsLink: 'condiciones de uso',
  digestPromise: (trialDays, free) =>
    free === null ? 'Un solo correo reúne las novedades de todas las fuentes que sigue; elige la frecuencia en "Mis suscripciones".'
      : `Un solo correo reúne las novedades de todas las fuentes que sigue: ${trialDays > 0 ? `cada día durante sus primeros ${trialDays} días, luego ` : ''}${free}, o cada día con un plan de pago. Puede cambiarlo en "Mis suscripciones".`,
  scheduleUntil: (now, until, then) => `${now} hasta el ${until}, luego ${then}`,

  feedErrorTitle: 'Fuente ilegible',
  feedErrorHeading: 'No se puede leer esta fuente',
  feedError: (code) => `No se puede leer esta fuente: ${feedErrors[code] ?? feedErrors.unexpected}`,
  chooseTitle: 'Elegir una fuente',
  chooseHeading: 'Esta página ofrece varias fuentes',
  chooseText: '¿Cuál desea recibir por correo electrónico?',
  chooseUntitled: 'Fuente sin título',
  feedErrorHelp: (service) =>
    `${service} acepta fuentes Atom y RSS. Compruebe la dirección: suele terminar en .xml, /feed, /rss o /atom.`,
  invalidFeedUrl: 'La dirección de la fuente no es válida.',
  invalidEmail: 'Esta dirección de correo electrónico no parece válida.',
  tooManyTitle: 'Demasiadas solicitudes',
  tooManyText: 'Vuelva a intentarlo dentro de una hora.',
  errorTitle: 'Error',
  errorText: 'Algo ha fallado. Vuelva a intentarlo en un momento.',
  notFoundTitle: 'Página no encontrada',
  notFoundText: 'Esta página no existe.',
  expiredTitle: 'Enlace caducado',
  confirmExpiredText: 'Este enlace ya no es válido. Vuelva a iniciar la suscripción desde el sitio web que le trajo hasta aquí.',
  invalidUnsubscribeTitle: 'Enlace no válido',
  invalidUnsubscribeText: 'Este enlace para darse de baja no es válido.',
  manageExpiredText: 'Este enlace ya no es válido. Solicite uno nuevo desde "Mis suscripciones".',

  checkMailboxTitle: 'Revise su correo',
  checkMailboxHeading: 'Revise su bandeja de entrada',
  checkMailboxText: 'Si la dirección es válida, le hemos enviado un correo de confirmación. Abra el enlace que contiene para confirmar la suscripción. No olvide mirar en la carpeta de correo no deseado.',
  checkMailboxNote: 'No se le enviará nada hasta que confirme.',

  confirmTitle: 'Confirmar',
  confirmHeading: 'Confirme su suscripción',
  confirmText: (feed, cadence) => `Recibirá las novedades de "${feed}": ${cadence}.`,
  confirmButton: 'Confirmar',
  confirmNote: 'Este botón evita que un programa que abre los enlaces de sus correos (un antivirus, por ejemplo) confirme en su nombre.',
  confirmedTitle: 'Suscripción confirmada',
  confirmedHeading: 'Listo',
  confirmedText: (feed) => `Recibirá las próximas novedades de "${feed}". Cada correo incluye un enlace para darse de baja con un clic.`,
  confirmedManage: 'Para cambiar la frecuencia o darse de baja:',
  confirmedUnsubscribe: 'darse de baja',

  unsubscribeTitle: 'Darse de baja',
  unsubscribeHeading: 'Darse de baja',
  unsubscribeText: (feed) => `¿Dejar de recibir las novedades de "${feed}"?`,
  unsubscribeButton: 'Darme de baja',
  unsubscribedTitle: 'Baja confirmada',
  unsubscribedHeading: 'Se ha dado de baja',
  unsubscribedText: 'No recibirá nada más de esta fuente. Si era su última suscripción, su dirección se ha borrado.',
  unsubscribedNote: '¿Ha sido un error? Basta con volver a suscribirse desde el sitio web de origen.',

  stopDigestTitle: 'Cancelar su resumen',
  stopDigestText: (n) => `¿Cancelar su resumen? Reúne ${feedsCount(n)}:`,
  stopDigestButton: 'Cancelar este resumen',
  stopDigestOther: 'Para darse de baja de una sola fuente, use el enlace que aparece debajo de ella en el correo, o:',
  stoppedDigestText: 'Ya no recibirá este resumen: sus suscripciones se han cancelado y su dirección se ha borrado.',

  accountTitle: 'Mis suscripciones',
  accountRequestText: 'Sin contraseña: escriba su dirección y recibirá un enlace, válido durante 24 horas, que abre sus suscripciones.',
  accountRequestButton: 'Enviarme el enlace',
  accountSentTitle: 'Enlace enviado',
  accountSentText: 'Si esta dirección está suscrita a al menos una fuente, se le acaba de enviar un enlace a sus suscripciones.',
  accountAddress: (email) => `Dirección: ${email}`,
  accountNone: 'Ninguna suscripción.',
  accountColFeed: 'Fuente',
  accountPending: 'pendiente de confirmación',
  accountStop: 'Dar de baja',
  watchPlanName: 'Watch',
  accountPlan: (plan) => `Plan ${plan}`,
  accountWatchHeading: 'Filtros y pausas',
  accountWatchIntro: 'Para cada fuente, reciba solo las publicaciones que contengan una de las palabras a incluir y ninguna de las palabras a excluir. Separe las palabras o expresiones con comas; las mayúsculas y los acentos no cuentan.',
  accountWatchHint: (plan) => `Con el plan ${plan}: alertas inmediatas sobre las palabras que elija, filtros por palabras clave para cada fuente, y pausas.`,
  accountIncludeLabel: 'Solo publicaciones con una de estas palabras',
  accountExcludeLabel: 'Nunca publicaciones con estas palabras',
  accountFiltersSave: 'Guardar los filtros',
  accountPauseLabel: 'Pausa',
  accountPauseDays: (days) => `durante ${days} días`,
  accountPauseOpen: 'hasta que la reanude',
  accountPauseNone: 'sin pausa',
  accountPauseSave: 'Aplicar',
  accountPauseNote: 'Lo que se publique durante una pausa no se envía después.',
  accountPausedUntil: (date) => `en pausa hasta el ${date}`,
  accountPausedOpen: 'en pausa',
  accountFiltered: 'filtrada',
  accountResult: {
    saved: 'Guardado.',
    limit: 'Los filtros son posibles en 50 fuentes como máximo.',
  },
  accountDeleteHeading: 'Darse de baja de todo',
  accountDeleteText: 'Elimina todas sus suscripciones y borra su dirección. Inmediato y definitivo.',
  accountDeleteButton: 'Darme de baja de todo y borrar mi dirección',
  accountErasedTitle: 'Dirección borrada',
  accountErasedText: 'Todas sus suscripciones se han cancelado y su dirección se ha borrado.',
  accountDigestHeading: 'Su resumen',
  accountDigestNow: (schedule) => `Recibe ${schedule}, que reúne todas sus fuentes.`,
  accountDailyNeedsPlan: (then) => `El resumen diario forma parte de un plan de pago: mientras tanto, recibe ${then}.`,
  accountHourLabel: 'Hora',
  accountDayLabel: 'Día del resumen semanal',
  accountMonthlyNote: 'Un resumen mensual llega el primer día de cada mes.',
  accountDigestSave: 'Guardar',
  accountPlansLink: 'Ver los planes',
  accountStyleHeading: 'El aspecto de sus correos',
  accountStyleLabel: 'Estilo',
  accountStyleExample: 'ejemplo',
  mailStyles: {
    classic: 'Clásico: títulos y resúmenes',
    compact: 'Compacto: solo títulos, para muchas fuentes',
    large: 'Letra grande',
    text: 'Texto sin formato',
  },
  dailyPlanName: 'Diario',

  publishersTitle: 'Editores',
  publishersHeading: 'Ofrezca sus novedades por correo electrónico',
  publishersIntro: (service) =>
    `No todos sus lectores usan un lector de fuentes, pero todos tienen una bandeja de entrada. Añada un enlace a ${service} junto a su fuente: sin scripts, sin cuentas, nada que instalar. Ninguna dirección pasa por su sitio web.`,
  publishersFeedLabel: 'Dirección de su fuente',
  publishersButton: 'Preparar el enlace',
  publishersLinkHeading: 'Un enlace',
  publishersButtonHeading: 'O un botón',
  publishersLinkText: 'Recibir las novedades por correo electrónico',
  publishersTry: 'Pruébelo:',
  publishersReadersLabel: 'Idioma de sus lectores',
  publishersReadersAuto: 'lo decide su navegador',
  publishersColorLabel: 'Color del botón',
  publishersPreview: 'Vista previa:',
  publishersCopy: 'Copie este código en su página. No contiene ningún script ni carga nada: sus lectores no son rastreados, ni por usted ni por nosotros.',
  publishersButtonCode: 'Código del botón',
  publishersTipsHeading: 'Lo que su fuente gana si contiene',
  publishersTips: (service, minutes) => [
    'un identificador estable por entrada (<id> en Atom, <guid> en RSS): evita los correos duplicados;',
    'un enlace por entrada, a la página que trata de ella;',
    'un resumen en texto sin formato: es lo que se leerá en el correo;',
    `cabeceras ETag o Last-Modified respetadas: ${service} lee su fuente aproximadamente cada ${minutes === 1 ? 'minuto' : `${minutes} minutos`}, una sola vez sea cual sea el número de suscriptores.`,
  ],

  cadenceShort: { daily: 'Diario', weekly: 'Semanal', monthly: 'Mensual' },
  planNames: { free: 'Gratuito', pro: 'Pro', business: 'Business' },
  publisherSignInHeading: 'Espacio de editor',
  publisherSignInText: 'Verifique su dominio para mostrar su nombre y un texto de bienvenida en la página de suscripción de sus fuentes, y para ver cuántas personas las siguen. Sin contraseña: le enviamos un enlace por correo electrónico.',
  publisherSignInButton: 'Enviarme un enlace de acceso',
  publisherTermsLabel: 'He leído y acepto las condiciones de uso, incluida la parte dedicada a los editores',
  publisherTermsRequired: 'Acepte las condiciones de uso para abrir un espacio de editor.',
  publisherSentText: 'Se acaba de enviar a esta dirección un enlace de acceso, válido durante 24 horas.',
  publisherTitle: 'Espacio de editor',
  publisherSignedIn: (email, plan) => `Sesión iniciada como ${email} · plan ${plan}`,
  publisherProfileHeading: 'Su perfil',
  publisherNameLabel: 'Nombre que verán los lectores',
  publisherWelcomeLabel: 'Texto de bienvenida',
  publisherProfileHint: 'Se muestra en la página de suscripción de sus fuentes en cuanto se verifique uno de sus dominios.',
  publisherSave: 'Guardar',
  publisherDomainsHeading: 'Sus dominios',
  publisherDomainLabel: 'Dominio (por ejemplo blog.example.org)',
  publisherAddDomain: 'Añadir',
  publisherNoDomain: 'Todavía no hay ningún dominio.',
  publisherVerified: (method, date) => `Verificado mediante ${method === 'dns' ? 'DNS' : 'archivo'} el ${date}`,
  publisherNotVerified: 'Aún no verificado',
  publisherCheck: 'Comprobar ahora',
  publisherRemove: 'Quitar',
  publisherProofIntro: (domain) => `Demuestre que controla ${domain} de una de estas dos formas y luego haga clic en "Comprobar ahora":`,
  publisherProofFile: 'publique un archivo en esta dirección que contenga esta línea:',
  publisherProofDns: 'o añada un registro DNS TXT con el nombre',
  publisherProofDnsValue: 'y el valor:',
  publisherResult: {
    verified: 'El dominio está verificado.',
    failed: 'Todavía no se ha encontrado la prueba. Los cambios de DNS pueden tardar un tiempo en aparecer.',
    invalid: 'Esto no parece un nombre de dominio.',
    limit: 'Ha alcanzado el número máximo de dominios.',
    'webhook-invalid': 'No es una dirección https.',
    'logo-saved': 'El logotipo se ha guardado.',
    'logo-removed': 'El logotipo se ha quitado.',
    'logo-domain': 'El logotipo debe estar en uno de sus dominios verificados.',
    'logo-invalid': 'Esta dirección no ofrece una imagen PNG, JPEG o WebP de 100 KB como máximo.',
    saved: 'Guardado.',
  },
  publisherFeedsHeading: 'Sus fuentes',
  publisherNoFeeds: 'Todavía nadie sigue ninguna fuente de sus dominios verificados.',
  publisherColFeed: 'Fuente',
  publisherColTotal: 'Total',
  publisherFewer: (n) => `menos de ${n}`,
  publisherCountsNote: (n) => `Solo se cuentan las suscripciones confirmadas. Las cifras inferiores a ${n} no se muestran, para que nadie pueda deducir quién se ha suscrito.`,
  publisherDeleteHeading: 'Eliminar el espacio de editor',
  publisherDeleteText: 'Borra su dirección, su perfil y sus dominios. Sus lectores conservan sus suscripciones.',
  publisherDeleteButton: 'Eliminar mi espacio de editor',
  publisherDeletedTitle: 'Espacio de editor eliminado',
  publisherDeletedText: 'Su dirección, su perfil y sus dominios se han borrado. Sus lectores conservan sus suscripciones.',
  publisherExpiredText: 'Este enlace ya no es válido. Solicite uno nuevo desde la página Editores.',
  publisherPlanUntil: (date) => `hasta el ${date}`,
  publisherProHint: (plan) => `Con el plan ${plan}: su logotipo en la página de suscripción, su imagen en los correos, su texto de bienvenida en el correo de confirmación, y las confirmaciones y bajas semana a semana.`,
  publisherLogoHeading: 'Logotipo',
  publisherLogoLabel: 'Dirección de su logotipo',
  publisherLogoHint: (kb) => `Una imagen PNG, JPEG o WebP de ${kb} KB como máximo, en uno de sus dominios verificados. Se copia aquí: los navegadores de los lectores nunca la cargan desde su sitio. Deje el campo vacío para quitarlo.`,
  publisherLogoSave: 'Guardar el logotipo',
  publisherMailHeading: 'Su imagen en los correos',
  publisherMailIntro: 'Su sección en los resúmenes de sus lectores y el correo de confirmación llevan su logotipo, su color y su tipo de letra. El resto del resumen pertenece al lector: también sigue otros sitios.',
  publisherMailColor: 'Color',
  publisherMailFont: 'Tipo de letra',
  mailFonts: {
    serif: 'Con serifa (Georgia)',
    sans: 'Sin serifa (Helvetica, Arial)',
    humanist: 'Redondeada (Trebuchet, Verdana)',
    mono: 'Máquina de escribir (Courier)',
  },
  publisherMailTagline: 'Una línea bajo su nombre (opcional)',
  publisherMailLogo: (kb) => `Su logotipo va dentro del propio correo y nunca se carga desde un servidor. Para ello debe ser una imagen PNG o JPEG de ${kb} KB como máximo.`,
  publisherMailSeeDigest: 'Ver un resumen',
  publisherMailSeeConfirmation: 'Ver el correo de confirmación',
  publisherGrowthHeading: 'Semana a semana',
  publisherGrowthIntro: (n) => `Suscripciones confirmadas y lectores que se dieron de baja, por semana, para cada fuente seguida por al menos ${n} personas.`,
  publisherGrowthNone: (n) => `Nada que mostrar por ahora: una fuente aparece aquí en cuanto la siguen al menos ${n} personas.`,
  publisherColWeek: 'Semana del',
  publisherColConfirmed: 'Confirmadas',
  publisherColStopped: 'Bajas',
  logoAlt: (name) => `Logotipo de ${name}`,
  publishedBy: (name) => `Publicado por ${name}`,
  verifiedDomain: (domain) => `dominio verificado ${domain}`,

  newsTitle: 'Noticias',
  newsFollow: 'Seguir estas noticias:',
  newsByEmail: 'por correo electrónico',
  newsFeed: 'fuente Atom',
  robotTitle: 'El robot',
  robotHeading: 'El robot que lee sus fuentes',
  robotIntro: (service) =>
    `${service} lee fuentes Atom y RSS para enviar sus novedades por correo electrónico a las personas que las han solicitado. Se identifica con la cabecera:`,
  robotPoints: (min, max) => [
    `Cada fuente se lee una sola vez por ronda, sea cual sea el número de suscriptores, cada ${min} a ${max} minutos.`,
    'Envía If-None-Match e If-Modified-Since, respeta Cache-Control: max-age y Retry-After, y espacia sus visitas cuando el servidor responde mal.',
    'Solo lee las fuentes a las que alguien está suscrito, y olvida las que ya nadie sigue.',
    'Si su fuente anuncia un hub de WebSub (<link rel="hub">), se suscribe a él y lee su fuente en menos de un minuto tras una notificación, y si no, solo cada 6 horas.',
  ],
  robotContact: 'Para preguntas, o para pedirle que se detenga:',

  legalTitle: 'Aviso legal',
  legalSections: (p) => [
    {
      heading: 'Editor',
      items: [
        p.company ? `${p.company}, sociedad por acciones simplificada (SAS)${p.capital ? ` con un capital social de ${p.capital}` : ''}` : '',
        p.address ? `Domicilio social: ${p.address}` : '',
        p.registration ? `Registro: ${p.registration}` : '',
        p.siret ? `SIRET: ${p.siret}` : '',
        p.vat ? `Número de IVA de la UE: ${p.vat}` : '',
        `Contacto: ${p.contact}`,
        p.director ? `Director de la publicación: ${p.director}` : '',
      ].filter(Boolean),
    },
    {
      heading: 'Alojamiento',
      items: [p.hostName, p.hostAddress, p.hostPhone ? `Teléfono: ${p.hostPhone}` : ''].filter(Boolean),
    },
    {
      heading: 'Datos personales',
      paragraphs: ['Qué recoge el servicio, por qué, durante cuánto tiempo, y sus derechos: consulte "Sus datos".'],
    },
    {
      heading: 'Código fuente',
      paragraphs: [`${p.service} es software libre, bajo la licencia GNU Affero General Public License, versión 3 o posterior. Su código fuente está disponible en ${p.sourceUrl}.`],
    },
    {
      heading: 'Legislación aplicable',
      paragraphs: ['Este aviso legal se rige por la legislación francesa. En caso de litigio, y tras un intento de resolución amistosa, los tribunales franceses serán los únicos competentes.'],
    },
  ],

  termsTitle: 'Condiciones de uso',
  termsUpdated: (date) => `Última actualización: ${date}.`,
  termsSections: (p) => [
    {
      heading: 'El servicio',
      paragraphs: [
        `${p.service} envía por correo electrónico las nuevas entradas de fuentes Atom y RSS a las personas que las solicitan. Lo gestiona ${p.operator} (consulte el aviso legal). Recibir las novedades es gratuito.`,
        'Usar el servicio implica aceptar estas condiciones. Si no las acepta, no lo utilice.',
      ],
    },
    {
      heading: 'Suscripción',
      items: [
        'Suscriba únicamente direcciones que sean suyas o que esté autorizado a utilizar. Cada suscripción debe confirmarse desde la propia dirección.',
        'Puede cambiar la frecuencia de su resumen, darse de baja de una fuente o borrar su dirección en cualquier momento: desde cualquier correo o desde "Mis suscripciones".',
        'No utilice el servicio para enviar solicitudes de forma masiva, para saturar una dirección ni para eludir sus límites. Las solicitudes que parezcan abusivas pueden rechazarse y su autor puede ser bloqueado.',
      ],
    },
    {
      heading: 'Contenido',
      paragraphs: [
        `Las fuentes pertenecen a sus editores. ${p.service} copia sus títulos, resúmenes y enlaces tal cual, sin verificarlos ni modificarlos, y no es responsable de ellos ni de los sitios web a los que enlazan.`,
        `Para denunciar un contenido ilícito, escriba a ${p.contact}: la fuente puede suspenderse para todos.`,
      ],
    },
    {
      heading: 'Editores',
      paragraphs: ['Estos puntos se aplican a cualquier persona que abra un espacio de editor.'],
      items: [
        'Verifique únicamente dominios que controle o que esté autorizado a representar. El dominio corresponde a quien lo haya verificado en último lugar; una prueba que desaparece se pierde.',
        'El nombre y el texto de bienvenida que muestre a los lectores deben ser exactos y lícitos, y no deben suplantar la identidad de nadie ni hacer publicidad de terceros. De lo contrario, pueden retirarse.',
        'Las cifras de suscriptores se ofrecen a título informativo, tal cual; las cifras inferiores a cinco no se muestran. Usted nunca ve las direcciones de los suscriptores y no debe intentar identificarlos.',
        'Puede eliminar su espacio de editor en cualquier momento. Un espacio que nunca verifica un dominio se elimina al cabo de 30 días.',
        'Si se ofrecen planes de pago, su precio y sus condiciones se indican antes de que contrate uno.',
      ],
    },
    {
      heading: 'Disponibilidad',
      paragraphs: [
        'El servicio se ofrece tal cual. Hace todo lo posible por entregar cada novedad una sola vez y a tiempo, pero no puede garantizarlo: las fuentes pueden no estar disponibles, y los proveedores de correo pueden retrasar o filtrar los correos.',
        'El servicio puede cambiar o dejar de prestarse. Si deja de prestarse, se avisará con antelación por correo electrónico a los suscriptores y editores cuando sea posible.',
      ],
    },
    {
      heading: 'Datos personales',
      paragraphs: ['Qué se recoge, por qué, durante cuánto tiempo, y sus derechos: consulte "Sus datos".'],
    },
    {
      heading: 'Cambios en estas condiciones',
      paragraphs: ['Estas condiciones pueden cambiar. La fecha indicada arriba corresponde a la última versión. Los editores aceptan la versión vigente cada vez que solicitan un enlace de acceso; los cambios importantes se anuncian por correo electrónico.'],
    },
    {
      heading: 'Legislación aplicable',
      paragraphs: [`Estas condiciones se rigen por la legislación del país en el que está establecido ${p.operator} (consulte el aviso legal). Preguntas: ${p.contact}.`],
    },
  ],

  privacyTitle: 'Sus datos',
  privacySections: (p) => [
    { heading: 'Quién es el responsable', paragraphs: [`${p.operator}, con quien puede contactar en ${p.contact}.`] },
    {
      heading: 'Qué se recoge',
      paragraphs: [
        'Su dirección de correo electrónico, y nada más: ni nombre, ni contraseña, ni cookies, ni seguimiento de aperturas o clics.',
        'También conservamos la lista de fuentes que sigue, la frecuencia con la que desea recibirlas, su idioma y las fechas en que se suscribió y confirmó.',
      ],
    },
    {
      heading: 'Para qué',
      paragraphs: [
        'Únicamente para enviarle las novedades de las fuentes que ha solicitado y los correos que el servicio necesita (confirmación, enlace a sus suscripciones).',
        'Base jurídica: su consentimiento, otorgado mediante la doble confirmación, que puede retirar en cualquier momento dándose de baja.',
      ],
    },
    {
      heading: 'Quién la ve',
      paragraphs: [
        `Nadie, salvo el operador y sus encargados del tratamiento (${p.processors}), que actúan únicamente en su nombre.`,
        'Los editores de las fuentes solo ven cuántos suscriptores tienen, nunca sus direcciones. Ninguna dirección se vende, se alquila ni se comparte. No hay publicidad en los correos.',
      ],
    },
    {
      heading: 'Durante cuánto tiempo',
      items: [
        `Sin confirmación, la dirección se borra al cabo de ${days(p.pendingDays)}.`,
        'Cuando se da de baja de su última fuente, se borra inmediatamente.',
        `Si los correos ya no se pueden entregar (la dirección no existe), los envíos se detienen y la dirección se borra al cabo de ${days(p.suspendedDays)}.`,
        'Si marca un correo como spam, la dirección se borra; solo se conserva una huella cifrada para no volver a escribirle nunca.',
      ],
    },
    {
      heading: 'Sus derechos',
      paragraphs: [
        `Puede ver sus suscripciones, cambiar su frecuencia, cancelarlas y borrar su dirección en cualquier momento desde "Mis suscripciones", o escribiendo a ${p.contact} para ejercer cualquier otro derecho (acceso, rectificación, oposición).`,
        'También puede presentar una reclamación ante su autoridad de protección de datos (en Francia, la CNIL: cnil.fr).',
      ],
    },
    {
      heading: 'Registros técnicos',
      paragraphs: ['Para limitar los abusos, el número de solicitudes por dirección IP y por dirección de correo electrónico se cuenta en forma de huellas, que se borran al cabo de dos días.'],
    },
  ],

  mail: {
    via: (feed, service) => `${feed} vía ${service}`,
    footerWhy: (feed, url) => `Recibe este correo porque esta dirección está suscrita a las novedades de "${feed}" (${url}).`,
    footerWhyShort: (feed) => `Recibe este correo porque esta dirección está suscrita a las novedades de "${feed}".`,
    footerUnsubscribe: 'Darse de baja con un clic',
    footerManage: 'Gestionar sus suscripciones',
    footerNoTracking: (service) => `${service} no rastrea la apertura de sus correos ni los clics en sus enlaces.`,
    digestHeading: { daily: 'Las novedades de hoy', weekly: 'Las novedades de esta semana', monthly: 'Las novedades de este mes' },
    count: (n) => updates(n),
    mergedSubject: (kind, n, feeds) =>
      `Su resumen ${kindAdj(kind)}: ${updates(n)} de ${feedsCount(feeds)}`,
    mergedUnsubscribeFeed: 'Darse de baja de esta fuente',
    mergedWhy: (feeds, kind) =>
      `Recibe este resumen ${kindAdj(kind)} porque esta dirección está suscrita a ${feeds === 1 ? 'esta fuente' : `estas ${feeds} fuentes`}.`,
    mergedStop: 'Cancelar este resumen (todas estas fuentes)',
    moreOn: (n, host) => `${n === 1 ? '1 más' : `${n} más`} en ${host}`,
    trialEnds: (date, then) => `Sus resúmenes diarios gratuitos terminan el ${date}; después, recibirá ${then}.`,
    dailyNeedsPlan: (then) => `Pidió un resumen diario: forma parte de un plan de pago, así que recibe ${then}.`,
    keepDaily: 'Recibir un resumen diario',
    ceilingSubject: (service) => `Su plan de ${service} y su número de suscriptores`,
    ceilingBody: (p) => `Hola:

Sus fuentes tienen ahora ${p.subscribers} suscriptores. Su plan ${p.plan} ofrece un resumen diario
a sus ${p.ceiling} primeros suscriptores; los demás reciben ahora sus novedades según su propio
plan (un resumen semanal para la mayoría). Todos siguen recibiendo cada novedad.

Para ofrecer un resumen diario a todos sus suscriptores, escriba a ${p.contact}.

--
${p.service}`,
    removedSubject: (feed) => `"${feed}" ya no está disponible`,
    removedBody: (p) => `Hola:

La fuente "${p.feed}" (${p.url}) se ha retirado de ${p.service}.
Su suscripción a ella ha finalizado. Si era su única suscripción, su dirección se ha
borrado. No tiene que hacer nada.

Preguntas: ${p.contact}

--
${p.service}`,
    deadSubject: (feed) => `"${feed}" ya no responde`,
    deadBody: (p) => [
      `Hola:`,
      `La fuente "${p.feed}" (${p.url}) no responde desde el ${p.since}: es posible que su sitio web la haya trasladado o cerrado. No recibirá sus novedades mientras siga sin responder.`,
      `Se sigue comprobando una vez al día. Si vuelve a funcionar, sus envíos se reanudarán automáticamente. De lo contrario, esta suscripción finalizará el ${p.until} y, si es la última, su dirección se borrará. No tiene que hacer nada.`,
      `Si el sitio web publica ahora su fuente en otra dirección, suscríbase a la nueva desde el sitio web.`,
    ],
    welcomeFrom: (name) => `Unas palabras de ${name}:`,
    confirmSubject: (host) => `Confirme su suscripción a las novedades de ${host}`,
    confirmBody: (p) => `Hola:

Alguien (probablemente usted) ha solicitado recibir por correo electrónico las novedades de:

  ${p.feed}
  ${p.url}${p.welcome}

Frecuencia: ${p.cadence}.

Para confirmar, abra este enlace y haga clic en "Confirmar":

  ${p.link}

Si no ha solicitado nada, no haga nada: no se le enviará ningún otro correo
y su dirección se borrará dentro de ${days(p.days)}.

--
${p.service} — ${p.baseUrl}
Contacto: ${p.contact}`,
    alreadySubject: (host) => `Ya tiene una suscripción a las novedades de ${host}`,
    alreadyBody: (p) => `Hola:

Se ha realizado una nueva solicitud de suscripción a las novedades de "${p.feed}"
para esta dirección, que ya está suscrita. No ha cambiado nada.

Para cambiar la frecuencia o darse de baja: ${p.manage}

--
${p.service} — ${p.baseUrl}`,
    publisherSubject: (service) => `Su espacio de editor — ${service}`,
    publisherBody: (p) => `Hola:

Este es el enlace a su espacio de editor en ${p.service}. Es válido durante 24 horas:

  ${p.link}

Si no ha solicitado nada, ignore este correo: no se ha creado nada.

-- 
${p.service} — ${p.baseUrl}`,
    manageSubject: (service) => `Su enlace de acceso — ${service}`,
    manageBody: (p) => `Hola:

Este es el enlace a sus suscripciones. Es válido durante 24 horas:

  ${p.link}

Allí puede ver sus suscripciones, cambiar su frecuencia o darse de baja de todo.
Si no ha solicitado nada, ignore este correo.

--
${p.service} — ${p.baseUrl}`,
  },
  // Varias fuentes a la vez, OPML, alertas, compartir
  join: {
    manyTitle: 'Seguir varias fuentes',
    manyHeading: (n) => `Seguir estas ${n} fuentes por correo`,
    manyIntro: 'Una dirección, una confirmación. Desmarque lo que no desee.',
    manyLegend: 'Fuentes',
    manyUnavailable: 'no se puede leer por ahora',
    manyNone: 'Ninguna de estas fuentes se puede leer por ahora.',
    confirmManyText: (n, cadence) => `Recibirá las novedades de ${n === 1 ? 'esta fuente' : `estas ${n} fuentes`}: ${cadence}.`,
    confirmedManyText: (n) => `Recibirá las próximas novedades de ${n === 1 ? 'esta fuente' : `estas ${n} fuentes`}. Cada correo contiene un enlace para darse de baja con un clic.`,
    confirmSubject: (n) => `Confirme su suscripción a ${n === 1 ? '1 fuente' : `${n} fuentes`}`,
    confirmBody: (p) => `Hola:

Alguien (probablemente usted) ha solicitado recibir por correo electrónico las novedades de:

${p.feeds}
${p.failed ? `\nEstas no se pudieron leer y se dejan aparte:\n\n${p.failed}\n` : ''}
Frecuencia: ${p.cadence}, en un solo correo.

Para confirmarlas todas, abra este enlace y haga clic en "Confirmar":

  ${p.link}

Si no ha solicitado nada, no haga nada: no se le enviará ningún otro correo
y su dirección se borrará dentro de ${p.days === 1 ? '1 día' : `${p.days} días`}.

--
${p.service} — ${p.baseUrl}
Contacto: ${p.contact}`,
    importTitle: 'Importar sus fuentes',
    importIntro: 'Su lector de fuentes puede exportar sus suscripciones en un archivo OPML (busque "Exportar" en sus ajustes). Indique aquí ese archivo: todas sus fuentes le llegarán en un solo correo.',
    importFile: 'Archivo OPML',
    importButton: 'Importar',
    importInvalid: 'Este archivo no es un archivo OPML o no contiene ninguna fuente.',
    importDone: (p) => `${p.added === 1 ? '1 fuente añadida' : `${p.added} fuentes añadidas`}${p.already ? `, ${p.already} ya seguida${p.already > 1 ? 's' : ''}` : ''}.`,
    importOver: (n, max) => `${n === 1 ? '1 fuente se ha dejado' : `${n} fuentes se han dejado`} aparte: una dirección puede seguir ${max} fuentes.`,
    importFailed: 'Estas no se pudieron leer:',
    importRunning: 'Se están leyendo las fuentes, lo que tarda unos minutos. Aparecerán en "Mis suscripciones".',
    moveHeading: 'Sus fuentes, en otro lugar',
    exportLink: 'Descargar mis fuentes (OPML)',
    moveText: 'Un archivo OPML funciona en todos los lectores de fuentes.',
    alertsHeading: 'Alertas',
    alertsIntro: (max) => `Un artículo con una de estas palabras, en cualquiera de sus fuentes, se le envía enseguida, sin esperar a su resumen. Como máximo, ${max} alertas al día.`,
    alertsLabel: 'Palabras o expresiones, separadas por comas',
    alertsSave: 'Guardar las alertas',
    alertHeading: (words) => `Nuevo: ${words}`,
    alertSubject: (words, title) => `Alerta (${words}): ${title}`,
    alertWhy: 'Recibe esta alerta porque pidió que se le avisara en cuanto estas palabras aparecieran en sus fuentes. Estos artículos no se repetirán en su resumen.',
    alertStop: 'Detener las alertas',
    alertStopText: '¿Detener las alertas? Su resumen continúa.',
    alertStopped: 'Las alertas se han detenido. Su resumen continúa.',
    formHeading: 'O un formulario',
    formText: 'Sus lectores escriben su dirección en su sitio. Nos llega directamente, sin pasar por su sitio, y la confirman por correo. El formulario adopta el aspecto de su página.',
    othersLabel: 'Más fuentes para el mismo enlace, una por línea (opcional)',
    formPrivacy: 'Qué hacemos con su dirección',
    shareTitle: 'Seguir cualquier sitio con un gesto',
    shareIntro: (service) => `En cualquier página web basta un gesto: ${service} encuentra las fuentes de la página y usted elige.`,
    shareBookmarkHeading: 'En un ordenador: un marcador',
    shareBookmarkText: 'Arrastre este enlace a su barra de marcadores. En una página que le guste, haga clic en él.',
    shareBookmarkLabel: (service) => `Seguir con ${service}`,
    sharePhoneHeading: 'En un teléfono Android: el menú Compartir',
    sharePhoneSteps: (service) => [
      'Abra este sitio en Chrome.',
      'En el menú, elija "Añadir a pantalla de inicio" y luego "Instalar".',
      `En una página que le guste, o en otra aplicación, elija "Compartir" y luego ${service}.`,
    ],
    shareNote: 'En un iPhone, los sitios no pueden aparecer en el menú Compartir: copie la dirección de la página y péguela aquí.',
    shareNothing: 'Lo que se ha compartido no contiene ninguna dirección web.',
  },
  // Búsqueda, API para editores
  search: {
    heading: 'Buscar en sus fuentes',
    label: 'Palabras que buscar en los títulos y resúmenes',
    button: 'Buscar',
    none: 'No se ha encontrado nada en las fuentes que sigue.',
    more: (n) => `Solo se muestran las ${n} más recientes: añada una palabra para precisar.`,
  },
  api: {
    heading: 'API y webhooks',
    intro: 'Lea sus cifras y ofrezca suscripciones desde su propio software; su servidor recibe aviso de lo que ocurre en sus fuentes.',
    docs: 'Documentación (en inglés)',
    keyNone: 'Todavía no hay clave de API.',
    keyCurrent: (hint) => `Su clave de API termina en ${hint}.`,
    keyCreate: 'Crear una clave',
    keyReplace: 'Sustituir la clave (la actual deja de funcionar)',
    keyRevoke: 'Eliminar la clave',
    keyNew: 'Su nueva clave de API',
    keyOnce: 'Cópiela ahora: no se volverá a mostrar. Guárdela en su servidor, nunca en una página web.',
    webhookLabel: 'Dirección a la que enviar sus webhooks (vacío: ninguna)',
    secret: 'Secreto que los firma:',
    test: 'Enviar una prueba',
    delivered: 'entregado',
    waiting: (error) => (error ? `a la espera de otro intento (${error})` : 'a la espera'),
    failed: (error) => `abandonado (${error})`,
  },
  // Síntesis y preguntas con IA, opcionales (src/ai/)
  ai: {
    languageName: 'Spanish',
    planNames: { focus: 'Focus', questions: 'Focus + Preguntas' },
    heading: 'Su síntesis',
    intro: (n) => `Diga lo que le importa, con sus palabras (${n} temas como máximo). Su resumen empezará con lo que haya de nuevo al respecto en sus fuentes, cada punto con un enlace a su origen.`,
    focusLabel: (i) => `Tema ${i}`,
    focusExample: 'Por ejemplo: el agua y las obras públicas en nuestra zona',
    consent: 'Acepto que lo que escribo aquí y los artículos de mis fuentes se envíen a Anthropic, una empresa de Estados Unidos, para redactar mis síntesis y respuestas. Mi dirección nunca se envía.',
    save: 'Guardar',
    withdraw: 'Para dejarlo, desmarque la casilla y guarde: lo que escribió se borra.',
    briefingHeading: 'Su síntesis',
    briefingNothing: 'Nada nuevo esta vez.',
    briefingNote: 'Redactado por una IA a partir de los artículos siguientes. Puede equivocarse: los enlaces llevan a las fuentes.',
    briefingReport: 'Señalar un error',
    reportText: '¿Avisarnos de que su última síntesis contenía un error? No se envía nada más.',
    reported: 'Gracias. Queda contado y nos ayuda a decidir qué mejorar.',
    questionHeading: 'Preguntar a sus fuentes',
    questionLabel: (days) => `Una pregunta sobre lo que sus fuentes han publicado en los últimos ${days} días`,
    questionButton: 'Preguntar',
    questionLeft: (n) => (n === 1 ? 'Le queda 1 pregunta este mes.' : `Le quedan ${n} preguntas este mes.`),
    questionNote: 'La respuesta tarda unos segundos. No se guardan ni la pregunta ni la respuesta.',
    answerNote: 'Redactado por una IA a partir de los artículos indicados. Puede equivocarse: compruebe las fuentes.',
    answerSources: 'Fuentes',
    answerNothing: 'Sus fuentes no dicen nada sobre esto. Pruebe con otras palabras.',
    answerQuota: 'Ha usado todas sus preguntas de este mes.',
    answerFailed: 'Esta vez no se ha podido dar una respuesta. Esta pregunta no cuenta: vuelva a intentarlo más tarde.',
    optoutHeading: 'Síntesis con IA',
    optoutText: 'Algunos lectores reciben una breve síntesis redactada por una IA a partir de las fuentes que siguen. No cita nada extensamente, y cada punto enlaza con su sitio.',
    optoutLabel: 'No usar mis fuentes para esto',
    privacy: (p) => ({
      heading: 'Síntesis y preguntas con IA',
      paragraphs: [
        'Solo para los lectores que han elegido un plan que las incluye y han dado su acuerdo en "Mis suscripciones": lo que han escrito (temas, preguntas) y artículos de las fuentes que siguen se envían a Anthropic, en Estados Unidos, que los trata por cuenta nuestra para redactar la síntesis o la respuesta. Su dirección de correo nunca se envía.',
        'Los temas se conservan hasta que se cambian o se retira el acuerdo, en la misma página, en cualquier momento. Las preguntas y respuestas no se conservan, solo su número en el mes.',
        `No se toma ninguna decisión sobre nadie por estos medios. Preguntas: ${p.contact}.`,
      ],
    }),
  },
  // Made-up feeds for the example emails (src/web/preview.ts)
  mailSample: [
    {
      title: 'El pequeño jardín',
      items: [
        { title: 'Qué sembrar en la primera semana cálida', summary: 'Los guisantes, las espinacas y las habas van directamente a la tierra. Los tomates deben esperar un poco más, por mucho que invite el sol.' },
        { title: 'Un estanque en un lavabo viejo', summary: 'Cuarenta litros de agua, tres plantas, y la primera rana llegó en menos de un mes.' },
      ],
    },
    {
      title: 'Ayuntamiento de San Ejemplo',
      items: [
        { title: 'Biblioteca: nuevo horario', summary: 'La biblioteca abre ahora los miércoles por la tarde hasta las 20 h y cierra los lunes por la mañana.' },
        { title: 'Obras en la calle de la Estación hasta el viernes', summary: 'Paso alterno entre la panadería y la oficina de correos. Los autobuses circulan con normalidad.' },
      ],
    },
  ],
};
