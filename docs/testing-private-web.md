# Testing Private-Web Code

Private-web code needs stricter testing rules than normal API clients because live responses can contain sensitive account data.

## Default Testing Strategy

Use mocked `fetch` tests with synthetic fixtures. Tests should assert:

- URL path and query parameters.
- Header presence for non-secret header names.
- Body key presence or absence.
- Safe fixed values such as `__user=0`.
- Request ordering and `__req` increments.
- Parser output after private fields are discarded.

Avoid asserting live token values, live account IDs, raw payload snippets, or full response snapshots.

## Live Validation

Do not run live Instagram commands casually. If live validation is explicitly approved, run it through a redacting wrapper that prints only shape data such as:

- exit code
- count
- number of printed entries
- whether a safe generic error occurred
- HTTP status class when needed

Never print the raw command output for `gram blocked list` or `gram timeline`, because it contains account names, media identifiers, and next-page cursors. Treat `gram timeline --media-links` and `gram timeline --verbose` as especially sensitive: media-link output intentionally includes direct media CDN URLs, and verbose output includes raw media ids, shortcodes, and source internals for debugging.

## Browser Runtime Diagnostics

Chrome DevTools or browser runtime inspection can be useful as an oracle, but only for key names, value lengths, and boolean markers. Do not capture cookies, tokens, response bodies, request bodies, screenshots, or visible blocked-account content.

For timeline GraphQL work, prefer sanitized synthetic fixtures that preserve only the response shape: `data.xdt_api__v1__feed__timeline__connection.edges`, supported `media` or `explore_story` nodes, `image_versions2.candidates`, `video_versions`, `carousel_media`, and `page_info`. Use fake CDN URLs in tests. Do not commit raw timeline responses, real media URLs, DASH prefetch payloads, profile image URLs, cookies, tokens, or captured browser request headers.

The browser runtime is for diagnosis, not the implementation path. Gram should keep the normal blocked-list flow Node-only.

## Validation Commands

Useful local checks:

```sh
pnpm exec vitest run tests/blocking.test.ts
pnpm exec vitest run tests/timeline.test.ts
pnpm exec vitest run tests/bootstrapAsyncParams.test.ts tests/tokens.test.ts
pnpm run typecheck
pnpm run build
pnpm exec biome check src/lib/blocking.ts tests/blocking.test.ts docs
```

Run broader tests when parser or CLI behavior changes.
