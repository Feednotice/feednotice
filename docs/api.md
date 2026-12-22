# Publisher API and webhooks

For publishers on the **business** plan (set by the operator: `cli.ts publisher plan <who>
business`). Keys and the webhook address are set in the publisher space.

Neither the API nor the webhooks ever say who subscribed. Numbers below 5 are withheld (`null`),
as in the publisher space, so that nobody can be guessed from them.

## API

JSON over HTTPS. Every call carries the key:

```sh
curl https://service.example/api/v1/feeds -H "Authorization: Bearer fnk_…"
```

The key is shown once, when created; the service keeps only its hash. Creating another replaces
it. Keep it on your server, never in a web page. At most 600 calls an hour.

### `GET /api/v1/feeds`

The feeds of your verified domains that someone follows.

```json
{
  "feeds": [
    {
      "url": "https://example.org/feed.xml",
      "title": "Example",
      "subscribers": 128,
      "weeks": [{ "week": "2026-12-14", "confirmed": 9, "stopped": 2 }]
    }
  ]
}
```

`subscribers` is `null` (and `weeks` empty) below 5. `week` is its Monday; the latest 12 weeks,
newest first.

### `POST /api/v1/subscriptions`

Asks for a subscription, from your own sign-up form for instance.

```sh
curl https://service.example/api/v1/subscriptions -H "Authorization: Bearer fnk_…" \
  -d '{"email": "reader@example.com", "feeds": ["https://example.org/feed.xml"], "lang": "en"}'
```

- `feeds`: 1 to 20 addresses, all on your verified domains.
- `lang` (optional): language of the emails; yours by default.

The answer is `202 {"status": "confirmation-sent"}`, whether or not the address already follows
the feed: the service never tells who follows what. **The person still has to confirm by
email.** Only send addresses whose owner has just asked for it. At most 100 requests an hour,
and three confirmation emails a day per address.

### Errors

`{"error": {"code": "…", "message": "…"}}` with status 400 (invalid JSON), 401 (key), 403 (plan,
or a feed that is not yours), 404, 405, 422 (a field, or a feed that cannot be read), 429 (too
many calls).

## Webhooks

Your server receives a `POST` with a JSON body when something happens:

| `type` | When | Contains |
|---|---|---|
| `entries.new` | new entries were seen in a feed | `feed` (`url`, `title`), `entries` (`title`, `link`, `published`), 50 at most |
| `feed.dead` | a feed has not answered for about three weeks, or said it is gone (410) | `feed`, `error` |
| `feed.alive` | it answers again | `feed` |
| `feeds.weekly` | on Monday, for the week before | `week`, `feeds` (`url`, `title`, `subscribers`, `confirmed`, `stopped`), those with 5 subscribers or more |
| `ping` | you asked for a test | nothing more |

Every body also has `type` and `created_at`. There is no event per subscription: its time alone
could say who subscribed.

Headers: `X-FeedNotice-Event`, `X-FeedNotice-Delivery` (a number, the same when an event is sent
again: use it to ignore repeats), and `X-FeedNotice-Signature: t=<unix time>,v1=<hex>`, where
`v1` is the HMAC-SHA256 of `<t>.<body>` with the secret shown in the publisher space. Check it,
and refuse a `t` that is too old:

```js
const [, t, v1] = /^t=(\d+),v1=([0-9a-f]+)$/.exec(req.headers['x-feednotice-signature']);
const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
const ok = v1.length === expected.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected))
  && Math.abs(Date.now() / 1000 - t) < 300;
```

Answer with a 2xx within 10 seconds. Otherwise the event is sent again after 1, 5 and 30
minutes, 2, 6, 12 and 24 hours, then given up. The address must be `https` and public; redirects
are not followed. The publisher space shows the latest events and what went wrong.
