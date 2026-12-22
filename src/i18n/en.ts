// English messages: the reference catalog. Plain text only; views and email templates escape it.

import type { FetchErrorCode } from '../feed/fetch.ts';
import type { FeedParseErrorCode } from '../feed/parse.ts';
import type { Cadence } from '../model.ts';

export type FeedErrorCode = FetchErrorCode | FeedParseErrorCode | 'unexpected' | 'no-feed-found' | 'several-feeds' | 'blocked';

export interface LegalParams {
  service: string;
  company: string;
  /** Share capital, already formatted for the language. */
  capital: string;
  address: string;
  registration: string;
  siret: string;
  vat: string;
  director: string;
  contact: string;
  hostName: string;
  hostAddress: string;
  hostPhone: string;
  sourceUrl: string;
}

export interface Section {
  heading: string;
  paragraphs?: string[];
  items?: string[];
}

const feedErrors: Record<FeedErrorCode, string> = {
  'invalid-url': 'this address is not valid.',
  'bad-scheme': 'only http and https addresses are accepted.',
  credentials: 'addresses containing a user name or password are not accepted.',
  'private-address': 'this address points to a private network.',
  'too-many-redirects': 'the server redirects too many times.',
  'no-location': 'the server sent an incomplete redirect.',
  'http-status': 'the server answered with an error.',
  'too-large': 'the feed is too large (more than 5 MB).',
  interrupted: 'the transfer was interrupted.',
  timeout: 'the server took too long to answer.',
  connect: 'the server could not be reached.',
  entities: 'the document declares XML entities, which are refused for safety.',
  malformed: 'the document is not well-formed XML.',
  'not-a-feed': 'this document is neither an Atom nor an RSS feed.',
  unexpected: 'the server gave an unexpected answer.',
  'no-feed-found': 'this page does not announce any Atom or RSS feed.',
  'several-feeds': 'this page announces several feeds.',
  blocked: 'it is not available on this service.',
};

export const en = {
  langName: 'English',
  /** "Label: value" (French puts a space before the colon). */
  label: (label: string) => `${label}:`,

  // Layout
  nav: { privacy: 'Your data', account: 'My subscriptions', publishers: 'Publishers', robot: 'The robot', legal: 'Legal notice', terms: 'Terms of use', source: 'Source code' },
  languageSwitch: 'Language',

  // Cadences and weekdays
  cadence: {
    daily: 'a daily digest',
    weekly: 'a weekly digest',
    monthly: 'a monthly digest',
  },
  weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  onWeekday: (day: string) => `on ${day}`,
  atHour: (h: number) => `${String(h).padStart(2, '0')}:00`,

  // Home
  homeTitle: 'Get a feed by email',
  homeHeading: "A website's updates, in your inbox",
  homeIntro: (service: string) =>
    `Many websites publish an Atom or RSS feed: the list of their latest posts. ${service} emails them to you, all your feeds in one digest. No account, no password, no ads, no tracking.`,
  feedUrlLabel: 'Feed or website address',
  feedUrlButton: 'Show this feed',
  home: {
    stepsHeading: 'How it works',
    steps: [
      'Paste the address of a feed, or simply of a website: its feeds are found for you. Many sites also offer a "Get updates by email" link.',
      'Enter your email address. One digest gathers all the feeds you follow, at the hour and on the day you choose.',
      'Confirm from the email you receive. From then on, each email has a one-click unsubscribe link.',
    ],
    promisesHeading: 'What you can count on',
    promises: [
      'No ads in the emails.',
      'No tracking: no pixel, no rewritten links, no cookie. Emails read the same without images.',
      'Your address is used only for these emails, never shared, and erased as soon as you stop your last subscription.',
      'One email for all your feeds, with a section per site, never one per post.',
      'If a site stops its feed, you are told, instead of being left waiting.',
    ],
    publishersHeading: 'You publish a website?',
    publishersText: (service: string) =>
      `Let your readers follow you by email with one link next to your feed: no script, no account, no list to manage. ${service} reads your feed politely, once whatever the number of subscribers, and your readers get your posts in their digest.`,
    publishersCta: 'Get the link or a button',
    faqHeading: 'Questions',
    faq: [
      { q: 'What is a feed?', a: 'A list of a website\'s latest posts, published at an address that programs can read (Atom or RSS). Most blogs, news sites and many public bodies have one, often linked with an orange icon.' },
      { q: 'I cannot find the feed address.', a: 'Paste the website\'s address instead: if the site announces a feed, it is found for you.' },
      { q: 'Do I need an account?', a: 'No. Your subscriptions are reached through a link sent to your address, valid for 24 hours, whenever you ask for it.' },
      { q: 'How do I stop?', a: 'With the link at the bottom of any email, in one click, or from "My subscriptions", where you can also erase your address.' },
    ],
  },

  // Subscribe page
  subscribeTitle: (feed: string) => `Subscribe to ${feed}`,
  feedLabel: 'Feed',
  siteLabel: 'Website',
  latestHeading: 'Latest items',
  noEntries: 'This feed has no items yet.',
  untitled: 'Untitled',
  receiveHeading: 'Get the next ones by email',
  emailLabel: 'Your email address',
  cadenceLegend: 'How often',
  subscribeButton: 'Get updates',
  subscribeNotice: (days: number) =>
    `We will send you an email with a confirmation link. Until you click it, nothing else will be sent to you, and your address will be erased after ${days} days. Your address is only used for these emails:`,
  privacyLink: 'what we do with it',
  subscribeTerms: 'By subscribing, you accept the',
  termsLink: 'terms of use',
  digestPromise: (trialDays: number, free: string | null) =>
    free === null ? 'One email gathers the updates of all the feeds you follow; you choose how often in "My subscriptions".'
      : `One email gathers the updates of all the feeds you follow: ${trialDays > 0 ? `every day for your first ${trialDays} days, then ` : ''}${free}, or daily with a paid plan. You can change it in "My subscriptions".`,
  scheduleUntil: (now: string, until: string, then: string) => `${now} until ${until}, then ${then}`,

  // Errors
  feedErrorTitle: 'Feed not readable',
  feedErrorHeading: 'This feed cannot be read',
  feedError: (code: FeedErrorCode) => `This feed cannot be read: ${feedErrors[code] ?? feedErrors.unexpected}`,
  chooseTitle: 'Choose a feed',
  chooseHeading: 'This page offers several feeds',
  chooseText: 'Which one would you like to receive by email?',
  chooseUntitled: 'Feed without a title',
  feedErrorHelp: (service: string) =>
    `${service} accepts Atom and RSS feeds. Check the address: it often ends with .xml, /feed, /rss or /atom.`,
  invalidFeedUrl: 'The feed address is not valid.',
  invalidEmail: "This email address doesn't look valid.",
  tooManyTitle: 'Too many requests',
  tooManyText: 'Please try again in an hour.',
  errorTitle: 'Error',
  errorText: 'Something went wrong. Please try again in a moment.',
  notFoundTitle: 'Page not found',
  notFoundText: 'This page does not exist.',
  expiredTitle: 'Link expired',
  confirmExpiredText: 'This link is no longer valid. Start the subscription again from the website that brought you here.',
  invalidUnsubscribeTitle: 'Invalid link',
  invalidUnsubscribeText: 'This unsubscribe link is not valid.',
  manageExpiredText: 'This link is no longer valid. Ask for a new one from "My subscriptions".',

  // After subscribing
  checkMailboxTitle: 'Check your inbox',
  checkMailboxHeading: 'Check your inbox',
  checkMailboxText: 'If the address is valid, a confirmation email is on its way. Open the link it contains to confirm the subscription. Remember to look in your spam folder.',
  checkMailboxNote: 'Nothing will be sent to you until you confirm.',

  // Confirmation
  confirmTitle: 'Confirm',
  confirmHeading: 'Confirm your subscription',
  confirmText: (feed: string, cadence: string) => `You will receive the updates of "${feed}": ${cadence}.`,
  confirmButton: 'Confirm',
  confirmNote: 'This button prevents software that opens the links in your emails (an antivirus, for example) from confirming on your behalf.',
  confirmedTitle: 'Subscription confirmed',
  confirmedHeading: 'Done',
  confirmedText: (feed: string) => `You will receive the next updates of "${feed}". Every email contains a one-click unsubscribe link.`,
  confirmedManage: 'To change how often or stop:',
  confirmedUnsubscribe: 'unsubscribe',

  // Unsubscribe
  unsubscribeTitle: 'Unsubscribe',
  unsubscribeHeading: 'Unsubscribe',
  unsubscribeText: (feed: string) => `Stop receiving the updates of "${feed}"?`,
  unsubscribeButton: 'Unsubscribe me',
  unsubscribedTitle: 'Unsubscribed',
  unsubscribedHeading: 'You are unsubscribed',
  unsubscribedText: 'You will receive nothing more for this feed. If it was your last subscription, your address has been erased.',
  unsubscribedNote: 'A mistake? Just subscribe again from the original website.',

  // Stopping a merged digest
  stopDigestTitle: 'Stop your digest',
  stopDigestText: (n: number) => `Stop your digest? It gathers ${n === 1 ? '1 feed' : `${n} feeds`}:`,
  stopDigestButton: 'Stop this digest',
  stopDigestOther: 'To stop only one feed, use the link under it in the email, or:',
  stoppedDigestText: 'You will no longer receive this digest: your subscriptions are stopped and your address is erased.',

  // Account
  accountTitle: 'My subscriptions',
  accountRequestText: 'No password: enter your address and you will receive a link, valid for 24 hours, that opens your subscriptions.',
  accountRequestButton: 'Send me the link',
  accountSentTitle: 'Link sent',
  accountSentText: 'If this address is subscribed to at least one feed, a link to your subscriptions has just been sent to it.',
  accountAddress: (email: string) => `Address: ${email}`,
  accountNone: 'No subscriptions.',
  accountColFeed: 'Feed',
  accountPending: 'awaiting confirmation',
  accountStop: 'Stop',
  watchPlanName: 'Watch',
  accountPlan: (plan: string) => `${plan} plan`,
  accountWatchHeading: 'Filters and pauses',
  accountWatchHint: (plan: string) => `With the ${plan} plan: instant alerts on the words you choose, keyword filters for each feed, and pauses.`,
  accountWatchIntro: 'For each feed, receive only the entries that contain one of the words to include, and none of the words to exclude. Separate words or phrases with commas; capitals and accents do not matter.',
  accountIncludeLabel: 'Only entries with one of these words',
  accountExcludeLabel: 'Never entries with these words',
  accountFiltersSave: 'Save the filters',
  accountPauseLabel: 'Pause',
  accountPauseDays: (days: number) => `for ${days} days`,
  accountPauseOpen: 'until I resume',
  accountPauseNone: 'not paused',
  accountPauseSave: 'Apply',
  accountPauseNote: 'Nothing published during a pause is sent afterwards.',
  accountPausedUntil: (date: string) => `paused until ${date}`,
  accountPausedOpen: 'paused',
  accountFiltered: 'filtered',
  accountResult: {
    saved: 'Saved.',
    limit: 'Filters can be set on 50 feeds at most.',
  } as Record<string, string>,
  accountDeleteHeading: 'Stop everything',
  accountDeleteText: 'Deletes all your subscriptions and erases your address. Immediate and final.',
  accountDeleteButton: 'Stop everything and erase my address',
  accountErasedTitle: 'Address erased',
  accountErasedText: 'All your subscriptions are stopped and your address is erased.',
  accountDigestHeading: 'Your digest',
  accountDigestNow: (schedule: string) => `You get ${schedule}, gathering all your feeds.`,
  accountDailyNeedsPlan: (then: string) => `Daily digests come with a paid plan: until then, you get ${then}.`,
  accountHourLabel: 'Time',
  accountDayLabel: 'Day of the weekly digest',
  accountMonthlyNote: 'A monthly digest comes on the first day of each month.',
  accountDigestSave: 'Save',
  accountPlansLink: 'See the plans',
  accountStyleHeading: 'How your emails look',
  accountStyleLabel: 'Style',
  accountStyleExample: 'example',
  mailStyles: {
    classic: 'Classic: titles and summaries',
    compact: 'Compact: titles only, for many feeds',
    large: 'Large type',
    text: 'Plain text, without any formatting',
  },
  dailyPlanName: 'Daily',

  // Publishers
  publishersTitle: 'Publishers',
  publishersHeading: 'Offer your updates by email',
  publishersIntro: (service: string) =>
    `Not all your readers use a feed reader, but they all have an inbox. Add a link to ${service} next to your feed: no script, no account, nothing to install. No address goes through your website.`,
  publishersFeedLabel: 'Your feed address',
  publishersButton: 'Prepare the link',
  publishersLinkHeading: 'A link',
  publishersButtonHeading: 'Or a button',
  publishersLinkText: 'Get updates by email',
  publishersTry: 'Try it:',
  publishersReadersLabel: 'Language of your readers',
  publishersReadersAuto: 'their browser decides',
  publishersColorLabel: 'Button colour',
  publishersPreview: 'Preview:',
  publishersCopy: 'Copy this code into your page. It contains no script and loads nothing: your readers are not tracked, by you or by us.',
  publishersButtonCode: 'Button code',
  publishersTipsHeading: 'What your feed gains from containing',
  publishersTips: (service: string, minutes: number): string[] => [
    'a stable identifier per item (<id> in Atom, <guid> in RSS): it prevents duplicate emails;',
    'a link per item, to the page about it;',
    'a plain-text summary: it is what will be read in the email;',
    `ETag or Last-Modified headers honored: ${service} reads your feed about every ${minutes} minutes, once whatever the number of subscribers.`,
  ],


  // Publisher space
  cadenceShort: { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' },
  planNames: { free: 'Free', pro: 'Pro', business: 'Business' },
  publisherSignInHeading: 'Publisher space',
  publisherSignInText: 'Verify your domain to show your name and a welcome text on the subscribe page of your feeds, and see how many people follow them. No password: we email you a link.',
  publisherSignInButton: 'Email me a sign-in link',
  publisherTermsLabel: 'I have read and accept the terms of use, including the part for publishers',
  publisherTermsRequired: 'Please accept the terms of use to open a publisher space.',
  publisherSentText: 'A sign-in link, valid for 24 hours, has just been sent to this address.',
  publisherTitle: 'Publisher space',
  publisherSignedIn: (email: string, plan: string) => `Signed in as ${email} · ${plan} plan`,
  publisherProfileHeading: 'Your profile',
  publisherNameLabel: 'Name shown to readers',
  publisherWelcomeLabel: 'Welcome text',
  publisherProfileHint: 'Shown on the subscribe page of your feeds once one of your domains is verified.',
  publisherSave: 'Save',
  publisherDomainsHeading: 'Your domains',
  publisherDomainLabel: 'Domain (for example blog.example.org)',
  publisherAddDomain: 'Add',
  publisherNoDomain: 'No domain yet.',
  publisherVerified: (method: string, date: string) => `Verified by ${method === 'dns' ? 'DNS' : 'file'} on ${date}`,
  publisherNotVerified: 'Not verified yet',
  publisherCheck: 'Check now',
  publisherRemove: 'Remove',
  publisherProofIntro: (domain: string) => `Prove that you control ${domain} in one of two ways, then click "Check now":`,
  publisherProofFile: 'publish a file at this address, containing this line:',
  publisherProofDns: 'or add a DNS TXT record named',
  publisherProofDnsValue: 'with the value:',
  publisherResult: {
    verified: 'The domain is verified.',
    failed: 'The proof was not found yet. DNS changes can take a while to appear.',
    invalid: "This doesn't look like a domain name.",
    limit: 'You have reached the maximum number of domains.',
    'webhook-invalid': 'This is not an https address.',
    'logo-saved': 'The logo is saved.',
    'logo-removed': 'The logo is removed.',
    'logo-domain': 'The logo must be on one of your verified domains.',
    'logo-invalid': 'This address does not give a PNG, JPEG or WebP image of 100 KB at most.',
    saved: 'Saved.',
  } as Record<string, string>,
  publisherFeedsHeading: 'Your feeds',
  publisherNoFeeds: 'No feed from your verified domains is followed yet.',
  publisherColFeed: 'Feed',
  publisherColTotal: 'Total',
  publisherFewer: (n: number) => `fewer than ${n}`,
  publisherCountsNote: (n: number) => `Only confirmed subscriptions are counted. Numbers below ${n} are not shown, so nobody can work out who subscribed.`,
  publisherDeleteHeading: 'Delete the publisher space',
  publisherDeleteText: 'Erases your address, profile and domains. Your readers keep their subscriptions.',
  publisherDeleteButton: 'Delete my publisher space',
  publisherDeletedTitle: 'Publisher space deleted',
  publisherDeletedText: 'Your address, profile and domains are erased. Your readers keep their subscriptions.',
  publisherExpiredText: 'This link is no longer valid. Ask for a new one from the Publishers page.',
  publisherPlanUntil: (date: string) => `until ${date}`,
  publisherProHint: (plan: string) => `With the ${plan} plan: your logo on the subscribe page, your look in emails, your welcome text in the confirmation email, and confirmations and departures week by week.`,
  publisherLogoHeading: 'Logo',
  publisherLogoLabel: 'Address of your logo',
  publisherLogoHint: (kb: number) => `A PNG, JPEG or WebP image of ${kb} KB at most, on one of your verified domains. It is copied here: readers' browsers never load it from your site. Leave the field empty to remove it.`,
  publisherLogoSave: 'Save the logo',
  publisherMailHeading: 'Your look in emails',
  publisherMailIntro: "Your section in your readers' digests, and the confirmation email, carry your logo, your colour and your font. The rest of the digest belongs to the reader: they follow other sites too.",
  publisherMailColor: 'Colour',
  publisherMailFont: 'Font',
  mailFonts: {
    serif: 'Serif (Georgia)',
    sans: 'Sans serif (Helvetica, Arial)',
    humanist: 'Rounded (Trebuchet, Verdana)',
    mono: 'Typewriter (Courier)',
  },
  publisherMailTagline: 'A line under your name (optional)',
  publisherMailLogo: (kb: number) => `Your logo is placed inside the email, never loaded from a server. For that it must be a PNG or JPEG of ${kb} KB at most.`,
  publisherMailSeeDigest: 'See a digest',
  publisherMailSeeConfirmation: 'See the confirmation email',
  publisherGrowthHeading: 'Week by week',
  publisherGrowthIntro: (n: number) => `Subscriptions confirmed and readers who left, per week, for each feed followed by at least ${n} people.`,
  publisherGrowthNone: (n: number) => `Nothing to show yet: a feed appears here once at least ${n} people follow it.`,
  publisherColWeek: 'Week of',
  publisherColConfirmed: 'Confirmed',
  publisherColStopped: 'Left',
  logoAlt: (name: string) => `Logo of ${name}`,
  publishedBy: (name: string) => `Published by ${name}`,
  verifiedDomain: (domain: string) => `verified domain ${domain}`,

  newsTitle: 'News',
  newsFollow: 'Follow this news:',
  newsByEmail: 'by email',
  newsFeed: 'Atom feed',
  // Robot
  robotTitle: 'The robot',
  robotHeading: 'The robot that reads your feeds',
  robotIntro: (service: string) =>
    `${service} reads Atom and RSS feeds to email their updates to the people who asked for them. It identifies itself with the header:`,
  robotPoints: (min: number, max: number): string[] => [
    `Each feed is read once per round, whatever the number of subscribers, every ${min} to ${max} minutes.`,
    'It sends If-None-Match and If-Modified-Since, honors Cache-Control: max-age and Retry-After, and backs off when the server answers badly.',
    'It only reads feeds someone is subscribed to, and forgets the ones nobody follows any more.',
    'If your feed announces a WebSub hub (<link rel="hub">), it subscribes to it and reads your feed within a minute of a notification, and only every 6 hours otherwise.',
  ],
  robotContact: 'Questions, or to ask it to stop:',

  // Privacy
  legalTitle: 'Legal notice',
  legalSections: (p: LegalParams): Section[] => [
    {
      heading: 'Publisher',
      items: [
        p.company ? `${p.company}, simplified joint-stock company (SAS)${p.capital ? ` with a share capital of ${p.capital}` : ''}` : '',
        p.address ? `Registered office: ${p.address}` : '',
        p.registration ? `Registration: ${p.registration}` : '',
        p.siret ? `SIRET: ${p.siret}` : '',
        p.vat ? `EU VAT number: ${p.vat}` : '',
        `Contact: ${p.contact}`,
        p.director ? `Publication director: ${p.director}` : '',
      ].filter(Boolean),
    },
    {
      heading: 'Host',
      items: [p.hostName, p.hostAddress, p.hostPhone ? `Phone: ${p.hostPhone}` : ''].filter(Boolean),
    },
    {
      heading: 'Personal data',
      paragraphs: ['What the service collects, why, for how long, and your rights: see "Your data".'],
    },
    {
      heading: 'Source code',
      paragraphs: [`${p.service} is free software under the GNU Affero General Public License, version 3 or later. Its source code is available at ${p.sourceUrl}.`],
    },
    {
      heading: 'Applicable law',
      paragraphs: ['This legal notice is governed by French law. In case of dispute, and after an attempt at amicable resolution, the French courts have sole jurisdiction.'],
    },
  ],

  termsTitle: 'Terms of use',
  termsUpdated: (date: string) => `Last updated: ${date}.`,
  termsSections: (p: { service: string; operator: string; contact: string }): Section[] => [
    {
      heading: 'The service',
      paragraphs: [
        `${p.service} emails the new entries of Atom and RSS feeds to the people who ask for them. It is run by ${p.operator} (see the legal notice). Receiving updates is free.`,
        'Using the service means accepting these terms. If you do not accept them, do not use it.',
      ],
    },
    {
      heading: 'Subscribing',
      items: [
        'Subscribe only addresses that are yours, or that you are allowed to use. Every subscription must be confirmed from the address itself.',
        'You can change how often you get your digest, stop a feed, or erase your address at any time: from any email, or from "My subscriptions".',
        'Do not use the service to send requests in bulk, to flood an address, or to get around its limits. Requests that look like abuse can be refused, and their author blocked.',
      ],
    },
    {
      heading: 'Content',
      paragraphs: [
        `The feeds belong to their publishers. ${p.service} copies their titles, summaries and links as they are, without checking or editing them, and is not responsible for them or for the websites they link to.`,
        `To report content that is unlawful, write to ${p.contact}: the feed can be suspended for everyone.`,
      ],
    },
    {
      heading: 'Publishers',
      paragraphs: ['These points apply to anyone who opens a publisher space.'],
      items: [
        'Verify only domains you control or are authorized to represent. Whoever proves a domain last holds it; a proof that disappears is lost.',
        'The name and welcome text you show to readers must be accurate, lawful, and must not impersonate anyone or advertise for third parties. They can be removed if they are not.',
        "Subscriber numbers are given for information, as they are; numbers below five are not shown. You never see subscribers' addresses, and must not try to identify them.",
        'You can delete your publisher space at any time. A space that never verifies a domain is deleted after 30 days.',
        'If paid plans are offered, their price and conditions are shown before you subscribe to one.',
      ],
    },
    {
      heading: 'Availability',
      paragraphs: [
        'The service is provided as it is. It does its best to deliver every update once and on time, but cannot guarantee it: feeds may be unavailable, and emails can be delayed or filtered by mailbox providers.',
        'The service may change, or stop. When it stops, subscribers and publishers are told by email beforehand where possible.',
      ],
    },
    {
      heading: 'Personal data',
      paragraphs: ['What is collected, why, for how long, and your rights: see "Your data".'],
    },
    {
      heading: 'Changes to these terms',
      paragraphs: ['These terms can change. The date above shows the latest version. Publishers accept the version in force each time they ask for a sign-in link; important changes are announced by email.'],
    },
    {
      heading: 'Applicable law',
      paragraphs: [`These terms are governed by the law of the country where ${p.operator} is established (see the legal notice). Questions: ${p.contact}.`],
    },
  ],

  privacyTitle: 'Your data',
  privacySections: (p: { operator: string; contact: string; processors: string; pendingDays: number; suspendedDays: number }): Section[] => [
    { heading: 'Who is responsible', paragraphs: [`${p.operator}, who can be reached at ${p.contact}.`] },
    {
      heading: 'What is collected',
      paragraphs: [
        'Your email address, and nothing else: no name, no password, no cookie, no tracking of opens or clicks.',
        'We also keep the list of feeds you follow, how often you want them, your language, and the dates you subscribed and confirmed.',
      ],
    },
    {
      heading: 'Why',
      paragraphs: [
        'Only to send you the updates of the feeds you asked for, and the emails the service needs (confirmation, link to your subscriptions).',
        'Legal basis: your consent, given by the double confirmation, which you can withdraw at any time by unsubscribing.',
      ],
    },
    {
      heading: 'Who sees it',
      paragraphs: [
        `No one but the operator and its processors (${p.processors}), who act only on its behalf.`,
        'Feed publishers only see how many subscribers they have, never their addresses. No address is sold, rented or shared. No ads in the emails.',
      ],
    },
    {
      heading: 'How long',
      items: [
        `Without confirmation, the address is erased after ${p.pendingDays} days.`,
        'When you unsubscribe from your last feed, it is erased immediately.',
        `If emails can no longer be delivered (the address does not exist), sending stops and the address is erased after ${p.suspendedDays} days.`,
        'If you report an email as spam, the address is erased; only an encrypted fingerprint is kept so we never write to you again.',
      ],
    },
    {
      heading: 'Your rights',
      paragraphs: [
        `You can see your subscriptions, change how often you get them, stop them and erase your address at any time from "My subscriptions", or by writing to ${p.contact} for any other right (access, rectification, objection).`,
        'You can also lodge a complaint with your data protection authority (in France, the CNIL: cnil.fr).',
      ],
    },
    {
      heading: 'Technical logs',
      paragraphs: ['To limit abuse, the number of requests per IP address and per email address is counted as fingerprints, erased after two days.'],
    },
  ],

  // Emails
  mail: {
    via: (feed: string, service: string) => `${feed} via ${service}`,
    footerWhy: (feed: string, url: string) => `You receive this email because this address is subscribed to the updates of "${feed}" (${url}).`,
    footerWhyShort: (feed: string) => `You receive this email because this address is subscribed to the updates of "${feed}".`,
    footerUnsubscribe: 'Unsubscribe in one click',
    footerManage: 'Manage your subscriptions',
    footerNoTracking: (service: string) => `${service} tracks neither the opening of its emails nor the clicks on their links.`,
    digestHeading: { daily: "Today's updates", weekly: "This week's updates", monthly: "This month's updates" },
    count: (n: number) => (n === 1 ? '1 update' : `${n} updates`),
    mergedSubject: (kind: Cadence, n: number, feeds: number) =>
      `Your ${kind} digest: ${n === 1 ? '1 update' : `${n} updates`} from ${feeds} feeds`,
    mergedUnsubscribeFeed: 'Unsubscribe from this feed',
    mergedWhy: (feeds: number, kind: Cadence) => `You receive this ${kind} digest because this address is subscribed to these ${feeds} feeds.`,
    mergedStop: 'Stop this digest (all these feeds)',
    moreOn: (n: number, host: string) => `${n} more on ${host}`,
    trialEnds: (date: string, then: string) => `Your free daily digests end on ${date}; after that, you will get ${then}.`,
    dailyNeedsPlan: (then: string) => `You asked for daily digests: they come with a paid plan, so you get ${then}.`,
    keepDaily: 'Get daily digests',
    ceilingSubject: (service: string) => `Your ${service} plan and your number of subscribers`,
    ceilingBody: (p: { plan: string; subscribers: number; ceiling: number; service: string; contact: string }) => `Hello,

Your feeds now have ${p.subscribers} subscribers. Your ${p.plan} plan offers daily digests to
your first ${p.ceiling} subscribers; the others now get your updates as their own plan allows
(a weekly digest for most). Everyone still receives every item.

To offer daily digests to all your subscribers, write to ${p.contact}.

--
${p.service}`,
    removedSubject: (feed: string) => `"${feed}" is no longer available`,
    removedBody: (p: { feed: string; url: string; service: string; contact: string }) => `Hello,

The feed "${p.feed}" (${p.url}) has been removed from ${p.service}.
Your subscription to it has ended. If it was your only subscription, your address has been
erased. There is nothing to do.

Questions: ${p.contact}

--
${p.service}`,
    deadSubject: (feed: string) => `"${feed}" no longer answers`,
    deadBody: (p: { feed: string; url: string; since: string; until: string }): string[] => [
      `Hello,`,
      `The feed "${p.feed}" (${p.url}) has not answered since ${p.since}: its website may have moved or closed it. You will not receive its updates while it stays silent.`,
      `It is still checked once a day. If it comes back, your updates resume by themselves. Otherwise, this subscription ends on ${p.until}, and if it is your last one, your address is erased. There is nothing to do.`,
      `If the website now publishes its feed at another address, subscribe to the new one from the website.`,
    ],
    welcomeFrom: (name: string) => `A word from ${name}:`,
    confirmSubject: (host: string) => `Confirm your subscription to updates from ${host}`,
    confirmBody: (p: { feed: string; url: string; welcome: string; cadence: string; link: string; days: number; service: string; baseUrl: string; contact: string }) => `Hello,

Someone (you, probably) asked to receive by email the updates of:

  ${p.feed}
  ${p.url}${p.welcome}

How often: ${p.cadence}.

To confirm, open this link and click "Confirm":

  ${p.link}

If you did not ask for anything, do nothing: no other email will be sent to you,
and your address will be erased in ${p.days} days.

--
${p.service} — ${p.baseUrl}
Contact: ${p.contact}`,
    alreadySubject: (host: string) => `You are already subscribed to updates from ${host}`,
    alreadyBody: (p: { feed: string; manage: string; service: string; baseUrl: string }) => `Hello,

A new subscription request to the updates of "${p.feed}" was made
for this address, which is already subscribed. Nothing has changed.

To change how often or unsubscribe: ${p.manage}

--
${p.service} — ${p.baseUrl}`,
    publisherSubject: (service: string) => `Your publisher space — ${service}`,
    publisherBody: (p: { link: string; service: string; baseUrl: string }) => `Hello,

Here is the link to your publisher space on ${p.service}. It is valid for 24 hours:

  ${p.link}

If you did not ask for anything, ignore this email: nothing has been created.

-- 
${p.service} — ${p.baseUrl}`,
    manageSubject: (service: string) => `Your access link — ${service}`,
    manageBody: (p: { link: string; service: string; baseUrl: string }) => `Hello,

Here is the link to your subscriptions. It is valid for 24 hours:

  ${p.link}

There you can see your subscriptions, change how often you get them, or stop everything.
If you did not ask for anything, ignore this email.

--
${p.service} — ${p.baseUrl}`,
  },
  // Several feeds at once, OPML, alerts, sharing
  join: {
    manyTitle: 'Follow several feeds',
    manyHeading: (n: number) => `Follow these ${n} feeds by email`,
    manyIntro: 'One address, one confirmation. Untick what you do not want.',
    manyLegend: 'Feeds',
    manyUnavailable: 'cannot be read right now',
    manyNone: 'None of these feeds can be read right now.',
    confirmManyText: (n: number, cadence: string) => `You will receive the updates of ${n === 1 ? 'this feed' : `these ${n} feeds`}: ${cadence}.`,
    confirmedManyText: (n: number) => `You will receive the next updates of ${n === 1 ? 'this feed' : `these ${n} feeds`}. Every email contains a one-click unsubscribe link.`,
    confirmSubject: (n: number) => `Confirm your subscription to ${n === 1 ? '1 feed' : `${n} feeds`}`,
    confirmBody: (p: { feeds: string; failed: string; cadence: string; link: string; days: number; service: string; baseUrl: string; contact: string }) => `Hello,

Someone (you, probably) asked to receive by email the updates of:

${p.feeds}
${p.failed ? `\nThese could not be read, and are left out:\n\n${p.failed}\n` : ''}
How often: ${p.cadence}, in one email.

To confirm them all, open this link and click "Confirm":

  ${p.link}

If you did not ask for anything, do nothing: no other email will be sent to you,
and your address will be erased in ${p.days} days.

--
${p.service} — ${p.baseUrl}
Contact: ${p.contact}`,
    importTitle: 'Import your feeds',
    importIntro: 'Your feed reader can export its subscriptions as an OPML file (look for "Export" in its settings). Give that file here: every feed in it will reach you in one email.',
    importFile: 'OPML file',
    importButton: 'Import',
    importInvalid: 'This file is not an OPML file, or it contains no feed.',
    importDone: (p: { added: number; already: number }) => `${p.added === 1 ? '1 feed added' : `${p.added} feeds added`}${p.already ? `, ${p.already} already followed` : ''}.`,
    importOver: (n: number, max: number) => `${n === 1 ? '1 feed was' : `${n} feeds were`} left out: an address can follow ${max} feeds.`,
    importFailed: 'These could not be read:',
    importRunning: 'The feeds are being read, which takes a few minutes. They will appear in "My subscriptions".',
    moveHeading: 'Your feeds, elsewhere',
    exportLink: 'Download my feeds (OPML)',
    moveText: 'An OPML file works in every feed reader.',
    alertsHeading: 'Alerts',
    alertsIntro: (max: number) => `An entry with one of these words, in any of your feeds, is sent to you at once instead of waiting for your digest. At most ${max} alerts a day.`,
    alertsLabel: 'Words or phrases, separated by commas',
    alertsSave: 'Save the alerts',
    alertHeading: (words: string) => `New: ${words}`,
    alertSubject: (words: string, title: string) => `Alert (${words}): ${title}`,
    alertWhy: 'You receive this alert because you asked to be told at once when these words appear in your feeds. These entries will not be repeated in your digest.',
    alertStop: 'Stop the alerts',
    alertStopText: 'Stop the alerts? Your digest continues.',
    alertStopped: 'The alerts are stopped. Your digest continues.',
    formHeading: 'Or a form',
    formText: 'Your readers type their address on your site. It goes straight to us, not through your site, and they confirm by email. The form takes the look of your page.',
    othersLabel: 'More feeds for the same link, one per line (optional)',
    formPrivacy: 'What we do with your address',
    shareTitle: 'Follow any site in one gesture',
    shareIntro: (service: string) => `On any web page, one gesture is enough: ${service} finds the feeds of the page and you choose.`,
    shareBookmarkHeading: 'On a computer: a bookmark',
    shareBookmarkText: 'Drag this link to your bookmarks bar. On a page you like, click it.',
    shareBookmarkLabel: (service: string) => `Follow with ${service}`,
    sharePhoneHeading: 'On an Android phone: the Share menu',
    sharePhoneSteps: (service: string): string[] => [
      'Open this site in Chrome.',
      'In the menu, choose "Add to Home screen", then "Install".',
      `On a page you like, or in another app, choose "Share", then ${service}.`,
    ],
    shareNote: 'On an iPhone, sites cannot appear in the Share menu: copy the address of the page and paste it here.',
    shareNothing: 'What was shared contains no web address.',
  },
  // Search, publisher API
  search: {
    heading: 'Search your feeds',
    label: 'Words to find in the titles and summaries',
    button: 'Search',
    none: 'Nothing found in the feeds you follow.',
    more: (n: number) => `Only the ${n} most recent are shown: add a word to narrow the search.`,
  },
  api: {
    heading: 'API and webhooks',
    intro: 'Read your numbers and offer subscriptions from your own software; have your server told of what happens in your feeds.',
    docs: 'Documentation',
    keyNone: 'No API key yet.',
    keyCurrent: (hint: string) => `Your API key ends with ${hint}.`,
    keyCreate: 'Create a key',
    keyReplace: 'Replace the key (the current one stops working)',
    keyRevoke: 'Remove the key',
    keyNew: 'Your new API key',
    keyOnce: 'Copy it now: it will not be shown again. Keep it on your server, never in a web page.',
    webhookLabel: 'Address your webhooks are sent to (empty: none)',
    secret: 'Secret that signs them:',
    test: 'Send a test',
    delivered: 'delivered',
    waiting: (error: string) => (error ? `waiting to try again (${error})` : 'waiting'),
    failed: (error: string) => `given up (${error})`,
  },
  // Optional AI briefings and questions (src/ai/)
  ai: {
    languageName: 'English',
    planNames: { focus: 'Focus', questions: 'Focus + Questions' } as Record<string, string>,
    heading: 'Your briefing',
    intro: (n: number) => `Say what matters to you, in your own words (${n} at most). Your digest will begin with what is new about it in your feeds, each point linked to its source.`,
    focusLabel: (i: number) => `Focus ${i}`,
    focusExample: 'For example: water and public works in our area',
    consent: 'I agree that what I write here, and the entries of my feeds, are sent to Anthropic, a company in the United States, to write my briefings and answers. My address is never sent.',
    save: 'Save',
    withdraw: 'Untick the box and save to stop: what you wrote is erased.',
    briefingHeading: 'Your briefing',
    briefingNothing: 'Nothing new this time.',
    briefingNote: 'Written by an AI from the entries below. It can be wrong: the links lead to the sources.',
    briefingReport: 'Report a mistake',
    reportText: 'Tell us that your latest briefing contained a mistake? Nothing else is sent with it.',
    reported: 'Thank you. It is counted, and helps us decide what to improve.',
    questionHeading: 'Ask your feeds',
    questionLabel: (days: number) => `A question on what your feeds published in the last ${days} days`,
    questionButton: 'Ask',
    questionLeft: (n: number) => (n === 1 ? '1 question left this month.' : `${n} questions left this month.`),
    questionNote: 'The answer takes a few seconds. Neither the question nor the answer is kept.',
    answerNote: 'Written by an AI from the entries listed. It can be wrong: check the sources.',
    answerSources: 'Sources',
    answerNothing: 'Your feeds say nothing about this. Try other words.',
    answerQuota: 'You have used your questions for this month.',
    answerFailed: 'No answer could be given this time. This question does not count: please try again later.',
    optoutHeading: 'AI briefings',
    optoutText: 'Some readers get a short briefing written by an AI from the feeds they follow. It quotes nothing at length, and every point links to your site.',
    optoutLabel: 'Do not use my feeds for this',
    privacy: (p: { contact: string }): Section => ({
      heading: 'AI briefings and questions',
      paragraphs: [
        'Only for readers who chose a plan that includes them, and who agreed on "My subscriptions": what they wrote (topics to watch, questions) and entries of the feeds they follow are sent to Anthropic, in the United States, which processes them on our behalf to write the briefing or the answer. Their email address is never sent.',
        'Topics are kept until they are changed or the agreement is withdrawn, on the same page, at any time. Questions and answers are not kept, only how many were asked in the month.',
        `Nothing is decided about anyone by these means. Questions: ${p.contact}.`,
      ],
    }),
  },
  // Made-up feeds for the example emails (src/web/preview.ts)
  mailSample: [
    {
      title: 'The Small Garden',
      items: [
        { title: 'What to sow in the first warm week', summary: 'Peas, spinach and broad beans can go straight into the ground. Tomatoes should wait a little longer, however tempting the sun may be.' },
        { title: 'A pond in an old washbasin', summary: 'Forty litres of water, three plants, and the first frog arrived within a month.' },
      ],
    },
    {
      title: 'Saint-Exemple Town Council',
      items: [
        { title: 'Library: new opening hours', summary: 'The library now opens on Wednesday evenings until 8 pm, and closes on Monday mornings.' },
        { title: 'Works on Station Road until Friday', summary: 'Traffic alternates between the bakery and the post office. Buses run as usual.' },
      ],
    },
  ],
};

export type Messages = typeof en;
