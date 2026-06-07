# Instagram Post Likers

`gram likers` lists safe identity fields for accounts that liked one Instagram post. It is read-only, but still authenticated and private-web backed.

## Command Contract

Usage:

```sh
gram likers <post-url-or-shortcode> [options]
```

The post reference is required. It can be a canonical Instagram post URL from `instagram.com` or `www.instagram.com` with `/p/<shortcode>/`, `/reel/<shortcode>/`, or `/tv/<shortcode>/`, including optional query strings or hashes. It can also be a path-only `/p/`, `/reel/`, or `/tv/` reference, or a bare shortcode using only `A-Z`, `a-z`, `0-9`, `_`, and `-`.

Gram rejects unsupported hosts, unsupported paths, missing shortcodes, slashes in bare shortcodes, invalid shortcode characters, empty input, and surrounding whitespace before any network request. Long share-style tokens inside supported Instagram post URLs are normalized to the canonical shortcode prefix. Bare long tokens are rejected before network, and long-token errors are generic and do not echo the rejected segment.

The command accepts the shared cookie options, `-n, --limit <count>` from 1 to 100, default 20, `--after <cursor>`, and `--all`. `-n` limits displayed likers from the current response unless `--all` is used. `--all` requests the current doc_id likers response once and prints every parsed user returned by that response. `--after` is currently accepted only for parser compatibility and fails before token bootstrap or GraphQL POST because no verified cursor exists for the current doc_id transport. Cookies must contain `sessionid`; `csrftoken`, LSD, `fb_dtsg`, and `jazoest` are sent when available.

## Request Contract

The implementation uses Instagram's current web GraphQL doc_id transport. Requests are sent to:

```text
https://www.instagram.com/api/graphql
```

The form body includes the doc_id and JSON variables:

```json
{ "doc_id": "24452425501069647", "variables": { "id": "<media_pk>" } }
```

The implementation converts the shortcode to Instagram's numeric media PK locally with BigInt and sends that PK as the `id` variable. It does not send the shortcode or legacy query hash.

It sends the same class of browser-like headers used by the GraphQL client and relationship readers, including cookie, content type, origin, referer, app id, requested-with, user-agent, optional csrf header, and optional `x-fb-lsd`. Header values from live traffic must not be copied into docs, tests, or fixtures.

The older REST endpoint remains documented as one-shot only:

```text
/api/v1/media/<media_pk>/likers/
```

Do not repurpose its `follow_ranking_token` as a cursor. Legacy query-hash `edge_liked_by` cursor pagination is not used by this command.

## Output Contract

The parser keeps only these fields from each user object:

- ID from `pk`, `pk_id`, `id`, or `user_id`
- `username`
- `full_name`
- `is_private`
- `is_verified`

The GraphQL response path is `data.xdt_api__v1__likes__media_id__likers.users`. The sibling `count` field is used only as a safe total count when it is a non-negative safe integer. No `pageInfo` is returned for the current doc_id transport.

Formatted output is human-readable and non-JSON. It must never print the post URL, shortcode, media PK, cookies, session IDs, CSRF tokens, claim values, profile image URLs, raw response JSON, email, phone number, `follow_ranking_token`, or raw private-web payloads.

## Pagination Boundary

Current doc_id cursor evidence is not verified. `--after` fails with `Instagram likers cursor pagination is not supported by the current doc_id transport.` before any network request. `--all` does not page; it performs the same one-shot doc_id request as normal likers and disables the local display limit so every parsed user in that response is printed.

Unsupported-pagination errors must not include the cursor, post URL, shortcode, media PK, cookies, raw GraphQL JSON, email, phone, or profile image URLs.

Known boundary:

- `/api/graphql` doc_id `24452425501069647` with `variables.id` is the supported request shape.
- `data.xdt_api__v1__likes__media_id__likers.users` is the supported user list path.
- `--after` is disabled pending verified cursor support for that doc_id.
- `--all` is one-shot only and must not invent cursor variables or promise multiple pages.
- REST `follow_ranking_token` is ignored and never printed.
- Tests and docs use synthetic request/response shapes only.

Do not validate those questions with pasted cookies, captured session headers, or saved raw responses. Use synthetic tests for code changes and document only sanitized request-shape findings.
