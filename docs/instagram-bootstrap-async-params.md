# Bootstrap Async Params

Instagram's browser runtime builds async request params with `getAsyncParams("POST")`. Gram mirrors the parts needed for blocked-list Bloks requests by parsing public bootstrap data from the blocked-accounts page.

## Data Sources

Relevant bootstrap sources include:

- `data-sjs` JSON scripts.
- `ScheduledServerJS` definitions.
- `Bootloader.handlePayload` payloads.
- `SiteData` scalar fields.
- `CurrentUserInitialData` only as a signal that the page is authenticated, not as the blocked-list body identity.
- `WebBloksVersioningID` for `__bkv`.

## Bitmap Fields

Meta encodes loaded module/resource indexes as compressed bitmaps. Gram computes these fields in Node:

- `__dyn`: loaded ServerJS module definitions.
- `__csr`: client-side resources from Bootloader payloads.
- `__hsdp`: Haste support-data payload indexes.
- `__hblp`: Haste bootloader payload indexes.
- `__sjsp`: ServerJS payload indexes when present.

The bitmap alphabet is Meta's `0-9a-zA-Z-_` alphabet. Index lists are deduped, sorted, run-length encoded, then chunked into six-bit symbols.

## Scalar Fields

The blocked-list body can include scalar async fields such as:

- `__hs`
- `__ccg`
- `__rev`
- `__hsi`
- `__spin_r`
- `__spin_b`
- `__spin_t`
- `__comet_req`
- `dpr`

Field availability can vary by page shell. Avoid treating exact lengths as contracts. Tests should lock behavior with synthetic fixtures, not live values.

## Practical Lesson

Do not chase perfect browser parity before testing a concrete failure. Browser runtime may emit fields like `__s` and `__crn`; the live blocker for the blocked-list app was not those fields. It was the identity mismatch: real user ID in `__user` and `av` instead of cookie-auth with `__user=0` and no `av`.
