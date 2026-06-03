# Bloks Response Parsing

Instagram Bloks responses can be normal JSON, JSON prefixed with `for (;;);`, or JSON containing Lispy Bloks expression strings. Gram parses these without storing raw live payloads.

## Response Normalization

The parser first strips the `for (;;);` prefix, then parses JSON. If JSON parsing fails, the CLI reports a generic safe error. It does not print the raw response.

## Error Envelopes

Instagram may return HTTP 200 with an error object. Any envelope containing these keys is treated as a failure:

- `error`
- `errorSummary`
- `errorDescription`

The reported CLI message stays generic so server-provided details are not leaked.

## User Extraction

The parser recursively walks arrays, objects, and known Bloks expression strings. It accepts several common user field names:

- ID: `pk`, `pk_id`, `id`, `user_id`
- Username: `username`
- Display name: `full_name`, `secondary_text`
- Flags: `is_private`, `is_verified`

Only safe output fields are retained: user ID, username, display name, private flag, and verified flag. Email, phone, profile image URLs, and unrelated private fields are discarded.

## Reloader Extraction

The initial shell can contain a Bloks async action with a data manifest. Gram looks for the blocked-accounts reloader app ID and extracts scalar params from its map.

The reloader parser intentionally handles noisy strings because unsupported Bloks calls can appear before or after the action we need.

## Fixture Policy

All tests use synthetic users and synthetic payload shapes. Do not paste live Bloks payloads into tests. Add small fake structures that lock parser behavior without preserving real account data.
