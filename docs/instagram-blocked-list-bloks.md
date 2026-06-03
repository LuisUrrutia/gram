# Blocked-List Bloks Flow

`gram blocked list` uses Instagram's private-web Bloks settings flow. It is read-only, but still authenticated.

## Sequence

1. GET the blocked-accounts settings page.
2. Extract runtime data from the HTML.
3. POST the blocked-list Bloks app request to `/async/wbloks/fetch/`.
4. Parse any users found in the initial response.
5. If the initial response contains a reloader action, POST the reloader app request.
6. Merge users from all parsed responses and print only safe fields.

## Runtime Data

The page supplies or helps compute:

- WebBloks version ID for `__bkv`.
- Web tokens such as `lsd`, `fb_dtsg`, and `jazoest`.
- Static async params such as `__hs`, `__ccg`, `__rev`, `__hsi`, spin fields, and Haste bitmaps.

The implementation computes the bootstrap bitmap fields in Node from public page bootstrap data. It does not run browser code as part of normal execution.

## App Request Shape

The first Bloks request uses:

- `appid=com.instagram.portable_settings.privacy.blocked_accounts_v2`
- `type=app`
- `__bkv=<runtime version id>`
- body fields from computed async params plus web tokens
- `params={}` for the initial app request
- `__user=0`
- no `av`

The `__user=0` and omitted `av` fields are the critical browser-runtime parity rule. Auth comes from cookies.

## Reloader Request Shape

The initial response can include a Bloks async action for:

`com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader`

When present, Gram POSTs the reloader with:

- `type=action`
- the same runtime version ID
- the same browser-shaped async body
- incremented `__req`
- reloader params extracted from the Bloks action

The same identity rule applies to reloaders: `__user=0`, no `av`.

## Unblock Action Shape

Browser unblock from the blocked-list screen is a two-step Bloks action:

1. POST `com.instagram.portable_settings.blocked_accounts.confirm_unblock_action_handler` with the current row params.
2. Confirm that the response exposes `com.instagram.portable_settings.blocked_accounts.unblock_action_handler`.
3. POST `com.instagram.portable_settings.blocked_accounts.unblock_action_handler` with the same row params.

The row params are built from the current blocked-list context:

- `container_id_of_list`
- `container_id_of_rows`
- `username`
- `user_id`
- `is_auto_blocked`

Gram does not store captured params. It loads the page runtime, follows the blocked-accounts reloader, finds the target row by numeric user ID, and builds synthetic action params from that current context. The same browser-shaped body rules apply: `__user=0`, no `av`, auth from cookies.

## Error Handling

Instagram often returns HTTP 200 for semantic errors. The parser rejects response envelopes containing `error`, `errorSummary`, or `errorDescription` and reports a safe generic message instead of printing server text.
