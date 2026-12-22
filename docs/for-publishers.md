# For publishers

How a website offers its readers email updates through a FeedNotice-based service. The
examples use `https://service.example`; replace it with the service's address.

## The link to add

Next to your feed link, add a plain link to the service with your feed's address:

```html
<a href="https://service.example/s?feed=https%3A%2F%2Fexample.org%2Ffeed.xml">Get updates by email</a>
```

- No script, no data passes through your site: it can stay static.
- Encode the feed address (`encodeURIComponent` in JavaScript, `urlencode` in PHP).
- Add `&lang=fr` for a French page; otherwise the reader's browser decides.
- The link can also carry your website's address instead of the feed's: the service finds the
  feeds your page announces (`<link rel="alternate" type="application/atom+xml">`) and offers a
  choice when there are several.

- Several feeds in one link: repeat the parameter (`/s?feed=…&feed=…`, 20 at most). The reader
  ticks what they want and confirms once: handy for a town and its departments, or a network of
  sites.

Or let the service prepare it: `https://service.example/publishers?feed=<your feed>` gives the
link and a button in your colour and your readers' language, ready to paste. The button is a
plain link with an inline style and an inline icon: no script, nothing loaded from elsewhere.

The same page prepares a **form**, for readers to type their address without leaving your site:

```html
<form action="https://service.example/s" method="post">
<input type="hidden" name="feed" value="https://example.org/feed.xml">
<label>Your email address <input type="email" name="email" autocomplete="email" required></label>
<button type="submit">Get updates by email</button>
<a href="https://service.example/privacy">What we do with your address</a>
</form>
```

The address goes straight from the reader's browser to the service: your site never sees it, and
the reader still confirms by email. The form has no style, so it takes your page's. If your site
sends a content security policy, allow the service in `form-action`.

In a template, for example with Astro:

```astro
---
const feed = new URL('/feed.xml', Astro.site).href;
const byEmail = `https://service.example/s?feed=${encodeURIComponent(feed)}`;
---
<a href="/feed.xml">RSS feed</a> · <a href={byEmail}>Get updates by email</a>
```

## A feed that works well by email

| Do | Why |
|---|---|
| Give every entry a **unique, stable identifier** (`<id>` in Atom, `<guid>` in RSS) | It is how new entries are told from old ones. Two entries sharing an identifier are taken for one, and the second is never sent |
| Give every entry its own **link** | The email's "Read" link goes there; without it, readers land on the feed's site |
| Put a **summary** in each entry | It is the body of the email (as plain text) |
| Answer `304 Not Modified` to conditional requests (`If-None-Match`, `If-Modified-Since`) | Your feed is then downloaded only when it changes |
| Keep dates honest (`published`, `updated`) | They are displayed; they are never used to decide what is new |

The service's `/robot` page says what it reads, how often and whom to contact.

## AI briefings

If the service offers them ([ai.md](ai.md)), some readers get a short briefing written by an AI
from the feeds they follow; every point links to the entry it comes from. To keep your feeds out
of it: tick the box in the publisher space, or have your server send the header
`tdm-reservation: 1` with the feed.

## WebSub: updates within a minute

By default the service reads a feed every 15 to 60 minutes. If your feed announces a WebSub hub,
new entries go out within about a minute of publication, and the service reads your feed only
every 6 hours as a safety net:

```xml
<link rel="hub" href="https://pubsubhubbub.appspot.com/"/>
<link rel="self" href="https://example.org/feed.xml"/>
```

Then ping the hub after each publication (`hub.mode=publish`, `hub.url=<your feed>`). Any
WebSub hub works, including one you run yourself. Notifications are only a signal to read the
feed: the content always comes from your feed itself.

## The publisher space

At `/publishers`, a publisher signs in with an emailed link, adds their domain and proves they
control it, with either:

- a file `https://<domain>/.well-known/feednotice.txt` containing the line
  `feednotice-verification=<token>`;
- or a DNS record `TXT _feednotice.<domain>` with the same value.

Once verified (and checked again every 30 days):

- the publisher's name and welcome text appear on the subscribe page of every feed of that
  domain and its subdomains;
- the space shows confirmed subscriptions per feed, and how often their readers chose to get
  their digest, never an address and never a number below 5.

Opening a space means accepting the service's terms of use (`/terms`), which include a part for
publishers. The split per cadence is hidden when a column would hold a small number. Nothing in
the publisher space is needed for the link to work.

### Paid plans

The operator can give a publisher a paid plan (`pro` or `business`), with or without an end
date. There is no price in this code: the operator decides what it costs and how it is paid.
A paid plan adds:

- **a logo** on the subscribe page: the publisher gives the address of a PNG, JPEG or WebP image
  (100 KB at most) on one of their verified domains. The service copies it once and serves it
  itself, so readers' browsers load nothing from the publisher's site. SVG is refused, since it
  can carry scripts. The logo disappears if the domain proof is lost;
- **their look in emails**: a colour, one of four fonts, a line under their name, and their logo,
  on the confirmation email and above their entries in each reader's digest. The rest of the
  digest is not theirs: it gathers other sites too, in the style the reader chose. The logo is
  carried inside the email, never loaded from a server; it must be a PNG or JPEG of 40 KB at most
  (WebP stays on the web page: Outlook cannot show it). There is no custom HTML. The publisher
  space shows an example of both emails. A feed that redirects to another host never gets the look;
- **the welcome text in the confirmation email**, set apart under "A word from <name>:";
- **week by week**: subscriptions confirmed and readers who left (unsubscribed, or erased their
  address), per feed and per week, for feeds followed by at least 5 people. Weeks start on Monday
  in the service's time zone; counts are kept about a year;
- **daily digests for their readers**: readers who asked for a daily digest get the publisher's
  feeds daily even without a paid plan of their own, for the first `SPONSOR_CEILING_PRO` (or
  `_BUSINESS`) subscribers of all the publisher's feeds, by date of confirmation. Above it, the
  others get their own plan's cadence, and the publisher is told by email (twice, a month
  apart). Readers who chose weekly or monthly keep their choice.

- with `business`: an **API** and **webhooks** ([api.md](api.md)).

When the plan ends, these extras stop at once. The name, welcome text on the page, counts and
every subscription stay: readers are never affected by a publisher's plan.

```sh
node src/cli.ts publisher plan editor@example.org pro 2027-12-31   # or a verified domain
node src/cli.ts publisher plan example.org free
node src/cli.ts publishers                                          # who has what
```
