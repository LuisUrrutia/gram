# Instagram Private-Web Notes

These notes capture implementation knowledge for Gram's Instagram private-web paths. They are intentionally safe: no cookies, tokens, live response bodies, blocked account names, user IDs, profile image URLs, or raw Bloks payloads belong here.

## Topics

- [Auth runtime](./instagram-auth-runtime.md): how cookies, web tokens, user-agent selection, `__user`, and `av` interact.
- [Post likers](./instagram-post-likers.md): the post URL or shortcode contract for `gram likers`, one-shot doc_id behavior, and the unsupported cursor boundary.
- [Blocked-list Bloks flow](./instagram-blocked-list-bloks.md): the request sequence for `gram blocked list`.
- [Bootstrap async params](./instagram-bootstrap-async-params.md): how public page bootstrap data becomes Meta-style async fields.
- [Bloks response parsing](./instagram-bloks-response-parsing.md): how the parser finds safe blocked-account fields and reloaders.
- [Testing private-web code](./testing-private-web.md): validation rules that avoid leaking real account data.

## Safety Rules

1. Use synthetic fixtures for tests and docs.
2. Never archive raw authenticated responses.
3. Never print or save cookies, tokens, request bodies, raw Bloks JSON, account names, account IDs, email, phone, or profile image URLs.
4. Treat live validation as exceptional and run it only through a redacting wrapper.
5. Prefer invariants over payload snapshots: field presence, key names, lengths, request counts, and response markers are usually enough.
