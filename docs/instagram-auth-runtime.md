# Instagram Auth Runtime

Instagram private-web requests authenticate primarily through cookies. For Gram's blocked-list flow, the Bloks request body must look like browser runtime output, but it must not carry the real account identity in body fields.

## Cookie Identity

Required cookies:

- `sessionid`: proves the authenticated session.
- `csrftoken`: required for CSRF headers and private-web requests.
- `ds_user_id`: useful for other endpoints, but not for the blocked-list Bloks body.

For `gram blocked list`, cookies identify the user. The Bloks body uses `__user=0` and omits `av`. Sending the real `ds_user_id` as `__user` or `av` caused Instagram to return a generic error envelope.

## Web Tokens

The blocked-list page can expose web tokens that are copied into the Bloks POST:

- `lsd`
- `fb_dtsg`
- `jazoest`

If `jazoest` is not directly present, it can be derived from `fb_dtsg` using Meta's numeric-token convention. These values are secrets in live runs and must never be printed.

## User Agent

Use `DEFAULT_USER_AGENT` unless the caller explicitly passes `--user-agent`. A special Chrome-like UA seeded an error route for the blocked-account settings page in live testing. The shared Gram UA seeded the correct route.

This does not mean arbitrary user agents are safe. It means the default should stay stable and explicit overrides should remain caller-owned.

## Request Body Identity Rule

For blocked-list Bloks app, reloader, confirm-unblock, and unblock-action requests:

- Send `__user=0`.
- Do not send `av`.
- Let cookies carry identity.

This differs from several other Instagram web endpoints where `ds_user_id` or actor fields may appear in the body. Do not generalize the blocked-list rule beyond blocked-list/unblock Bloks actions without checking the target endpoint.
