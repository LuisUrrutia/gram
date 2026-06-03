# gram

TypeScript ESM CLI for inspecting the logged-in Instagram account, listing relationships and blocked accounts, and confirmed private-web mutations such as Notes, profile bio updates, and user-id or handle block/unblock actions.

## Safety model

`gram note set <text>` sends the live Instagram Note mutation by default. Treat it as a mutating command: if valid credentials and tokens are available, it updates the active Instagram Note.

Use `--dry-run` to preview without network mutation. Dry-run does not fetch Instagram home HTML or resolve web tokens, even when `--resolve-web-tokens` is present. Dry-run output is intentionally short: it says no Instagram Note was sent, shows the note text that would be sent, and reminds you to run without `--dry-run` to send it.

The CLI does not print raw cookie headers, session ids, CSRF tokens, LSD tokens, `fb_dtsg`, `jazoest`, endpoint, method, doc id, friendly name, actor source, cookie source, cookie names, token names, redacted headers, or response JSON in dry-run output. Dry-run intentionally prints the note body so you can verify the text before sending.

`gram whoami` uses non-mutating Instagram GET requests. It prints only account identity fields and never prints raw cookies, token values, email, phone number, or profile image URLs.

`gram following` and `gram followers` are read-only commands that use non-mutating Instagram GET requests. They print concise relationship lists with only safe identity fields: username, display name, user id, private/verified markers, and safe profile follower/following counts when relationship details are unavailable. They never print raw cookies, session ids, CSRF tokens, email, phone number, profile image URLs, or response JSON.

`gram profile bio set <text> --yes`, `gram blocked block <id|handle> --yes`, and `gram blocked unblock <id|handle> --yes` are mutating private-web commands. They require cookies containing `sessionid` and `csrftoken`, require explicit `--yes`, and should not be live-validated casually. Their success output never prints raw cookies, CSRF tokens, response JSON, email, phone number, profile image URLs, or the new bio text.

`gram blocked list` is read-only, but it still requires authenticated cookies containing `sessionid` and `csrftoken`. It fetches the blocked-accounts page, parses public bootstrap data, computes Meta-style async params and Haste bitmaps in Node, posts the Bloks settings request, follows the embedded reloader, and prints only safe identity fields. It never prints raw cookies, CSRF tokens, raw Bloks response JSON, email, phone number, or profile image URLs. GraphQL block/unblock is out of scope; Gram uses the simpler web friendship POST endpoints after resolving handles to numeric user ids.

## Usage

```sh
npm install --package-lock=false
npm run build
npx @luisurrutia/gram note set "gm" --cookie-header "csrftoken=fake; ds_user_id=123; sessionid=fake" --lsd fake-lsd --dry-run
```

After installation or build, the package exposes the `gram` bin:

```sh
gram setup --browser dia
gram note set "gm" --browser chrome --profile "Default" --dry-run
```

Show the logged-in account:

```sh
gram whoami --browser dia
gram help whoami
```

List relationships for the logged-in or target account:

```sh
gram following -n 20 --browser dia
gram following --user 12345678 -n 10 --browser dia
gram following --user luisurrutiaf -n 10 --browser dia
gram followers -n 20 --browser dia
gram followers --user 12345678 -n 10 --browser dia
gram followers --user luisurrutiaf -n 10 --browser dia
```

Run confirmed private-web mutations only when you intend to change the logged-in account:

```sh
gram profile bio set "building in public" --yes --browser dia
gram blocked block 12345678 --yes --browser dia
gram blocked block loredetaz --yes --browser dia
gram blocked unblock 12345678 --yes --browser dia
```

List blocked accounts without mutating the account:

```sh
gram blocked list --browser dia
```

Save a browser cookie source for later commands:

```sh
gram setup
gram setup --browser dia
```

Preview without sending a request:

```sh
gram note set "gm" --browser dia --dry-run
```

## Commands

### `gram setup`

```sh
gram setup [options]
```

Detects a usable Instagram cookie source, validates it with a non-mutating `whoami` request, and saves cookie-source metadata to the user config. It does not save raw cookies or web tokens.

Options:

- `--browser <dia|chrome|arc|brave|safari|firefox>` limits detection to one browser source.
- `--profile <name>` selects a browser profile where supported.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.

Examples:

```sh
gram setup
gram setup --browser dia
```

### `gram whoami`

```sh
gram whoami [options]
```

Shows the logged-in Instagram account using non-mutating GET requests. Output follows the Bird-style account summary:

```text
user: @luisurrutiaf (Luis Urrutia)
user_id: 12345
engine: web
credentials: dia
```

Options:

- `--browser <dia|chrome|arc|brave|safari|firefox>` loads browser cookies.
- `--profile <name>` selects a browser profile where supported.
- `--cookie-header <header>` supplies a manual Cookie header and keeps it internal.
- `INSTAGRAM_COOKIE_HEADER` is the manual cookie fallback environment variable.
- `--user-agent <ua>` overrides the default user agent.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.

`whoami` requires cookies containing at least `sessionid`. If `ds_user_id` is present, Gram can use it for the fallback profile endpoint, but it is not printed as a cookie value.

### `gram following`

```sh
gram following [options]
```

Lists accounts the target user follows using non-mutating Instagram GET requests. Numeric user ids go directly to friendship endpoints. Handles, with or without `@`, resolve through `web_profile_info` first.

Options:

- `--user <id|handle>` selects the target Instagram numeric user id or handle. If omitted, Gram uses `ds_user_id` from cookies.
- `-n, --limit <count>` controls the number of accounts to print, from 1 to 100. The default is 20.
- `--browser <dia|chrome|arc|brave|safari|firefox>` loads browser cookies.
- `--profile <name>` selects a browser profile where supported.
- `--cookie-header <header>` supplies a manual Cookie header and keeps it internal.
- `INSTAGRAM_COOKIE_HEADER` is the manual cookie fallback environment variable.
- `--user-agent <ua>` overrides the default user agent.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.

Examples:

```sh
gram following -n 20 --browser dia
gram following --user 12345678 -n 10 --browser dia
gram following --user luisurrutiaf -n 10 --browser dia
```

Output is human-readable, not JSON:

```text
following for user_id: 12345
count: 1
1. @alice (Alice Example) user_id: 111 [private] [verified]
```

When Gram knows the profile total from handle resolution and a limit returns only part of the list, it prints the total and retrieved counts separately:

```text
following for user_id: 73306530856
total: 19
retrieved: 10
1. @user1 user_id: 1
```

When a profile exists but relationship details are private, blocked, or inaccessible, Gram prints the relevant profile count when available and `details unavailable: profile may be private, blocked, or inaccessible.` instead of `count: 0`:

```text
following for user_id: 295964535
count: 918
details unavailable: profile may be private, blocked, or inaccessible.
```

### `gram followers`

```sh
gram followers [options]
```

Lists accounts following the target user using non-mutating Instagram GET requests. Numeric user ids go directly to friendship endpoints. Handles, with or without `@`, resolve through `web_profile_info` first.

Options are the same as `gram following`.

Examples:

```sh
gram followers -n 20 --browser dia
gram followers --user 12345678 -n 10 --browser dia
gram followers --user luisurrutiaf -n 10 --browser dia
```

If no accounts are returned, Gram prints a clear empty-list message such as `No followers found.`.

### `gram note set`

```sh
gram note set <text> [options]
```

Options:

- `--browser <dia|chrome|arc|brave|safari|firefox>` loads browser cookies.
- `--profile <name>` selects a browser profile where supported.
- `--cookie-header <header>` supplies a manual Cookie header and keeps it internal.
- `INSTAGRAM_COOKIE_HEADER` is the manual cookie fallback environment variable.
- `--actor-id <id>` overrides the actor id; otherwise `ds_user_id` from cookies is used.
- `--doc-id <id>` overrides the default `26976935465280433` GraphQL doc id.
- `--lsd <token>`, `--fb-dtsg <token>`, and `--jazoest <token>` override web tokens.
- Live sends automatically GET `https://www.instagram.com/` to discover missing required web tokens such as LSD before the mutation.
- `--resolve-web-tokens` forces that discovery before a live send even when overrides are present. It does not run during `--dry-run`.
- `--user-agent <ua>` overrides the default user agent.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.
- `--dry-run` previews the note text and prepared credentials without sending a request.

### `gram profile bio set`

```sh
gram profile bio set <text> --yes [options]
```

Updates the logged-in profile biography. Gram first fetches the current editable profile form data, preserves the returned editable fields, changes only `biography`, and submits the form-encoded edit request.

Options:

- `--yes` confirms the mutating profile update and is required.
- `--browser <dia|chrome|arc|brave|safari|firefox>` loads browser cookies.
- `--profile <name>` selects a browser profile where supported.
- `--cookie-header <header>` supplies a manual Cookie header and keeps it internal.
- `INSTAGRAM_COOKIE_HEADER` is the manual cookie fallback environment variable.
- `--user-agent <ua>` overrides the default user agent.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.

Live execution requires cookies containing `sessionid` and `csrftoken`. Output is human-readable and intentionally omits the new bio text, raw cookies, CSRF token, raw response JSON, email, phone number, and profile image URLs.

### `gram blocked list`

```sh
gram blocked list [options]
```

Lists blocked accounts for the logged-in user. This command is read-only and does not require `--yes`, but it still requires authenticated cookies containing `sessionid` and `csrftoken`.

Gram first fetches `https://www.instagram.com/accounts/blocked_accounts/`, parses public bootstrap data, computes the current WebBloks version id, Meta-style async params, and Haste bitmaps in Node, then POSTs a first-page request to the Bloks settings endpoint. When that first response is only a Bloks shell, Gram follows the embedded blocked-accounts reloader action and parses the returned rows. Output is human-readable and relationship-style:

```text
blocked for current user
count: 1
1. @alice (Alice Example) user_id: 111 [private] [verified]
```

Options:

- `--browser <dia|chrome|arc|brave|safari|firefox>` loads browser cookies.
- `--profile <name>` selects a browser profile where supported.
- `--cookie-header <header>` supplies a manual Cookie header and keeps it internal.
- `INSTAGRAM_COOKIE_HEADER` is the manual cookie fallback environment variable.
- `--user-agent <ua>` overrides the default user agent.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.

### `gram blocked block` / `gram blocked unblock`

```sh
gram blocked block <id|handle> --yes [options]
gram blocked unblock <id|handle> --yes [options]
```

Blocks or unblocks an Instagram user id or handle.

`block` uses the friendship POST endpoint. `unblock` loads the blocked-list Bloks runtime, finds the target row, then posts the confirm and final unblock action handlers. Handles, with or without a leading `@`, resolve through `web_profile_info` first and then use the resolved numeric user id for the mutation.

Options:

- `--yes` confirms the mutating block/unblock change and is required.
- `--browser <dia|chrome|arc|brave|safari|firefox>` loads browser cookies.
- `--profile <name>` selects a browser profile where supported.
- `--cookie-header <header>` supplies a manual Cookie header and keeps it internal.
- `INSTAGRAM_COOKIE_HEADER` is the manual cookie fallback environment variable.
- `--user-agent <ua>` overrides the default user agent.
- `--bridge-path <path>` points at a custom `DiaCookieBridge` executable.

GraphQL block/unblock is intentionally out of scope. `gram blocked list` and the unblock action flow use the Bloks settings endpoint and never print raw Bloks response JSON.

## Cookie sources

Manual cookies are accepted through `--cookie-header` or `INSTAGRAM_COOKIE_HEADER`. The raw header is used only in memory for request preparation and is not printed in dry-run summaries.

Saved user config lives at `$XDG_CONFIG_HOME/gram/config.json`. If `XDG_CONFIG_HOME` is not set, Gram uses `~/.config/gram/config.json`.

The config file is strict JSON with this shape:

```json
{
  "cookies": {
    "browser": "dia",
    "profile": "Default",
    "bridgePath": "/path/to/DiaCookieBridge"
  }
}
```

Only `cookies.browser` is required. `cookies.profile` and `cookies.bridgePath` are optional.

Cookie source precedence is:

1. `--cookie-header`
2. `INSTAGRAM_COOKIE_HEADER`
3. Explicit browser flags such as `--browser`, `--profile`, and `--bridge-path`
4. Saved user config
5. An actionable error that asks you to pass cookies, choose a browser source, or run `gram setup`

The saved config never stores raw cookies, session IDs, CSRF tokens, LSD tokens, `fb_dtsg`, or `jazoest`.

Chrome, Arc, Brave, Safari, and Firefox use `@steipete/sweet-cookie` from Node. Arc and Brave are queried through the Chrome browser backend with the appropriate Chromium browser selector.

Dia uses the Swift bridge under `swift/DiaCookieBridge` because Dia uses `Dia Safe Storage`. Build it with:

```sh
swift build --package-path swift/DiaCookieBridge -c release
```

The bridge depends on SweetCookieKit `0.4.1`, queries `instagram.com`, writes JSON cookie records to stdout, and writes diagnostics only to stderr without raw cookie values.

## Note mutation details

The execution path uses `https://www.instagram.com/api/graphql` with a form-urlencoded POST, `fb_api_caller_class=RelayModern`, `fb_api_req_friendly_name=usePolarisCreateInboxTrayItemSubmitMutation`, default `doc_id=26976935465280433`, and this variables shape:

```json
{
  "input": {
    "actor_id": "<actor-id>",
    "client_mutation_id": "1",
    "additional_params": {
      "note_create_params": {
        "note_style": 0,
        "text": "<text>"
      }
    },
    "audience": 0,
    "inbox_tray_item_type": "note"
  }
}
```

Live execution requires a Cookie header containing `sessionid` and `csrftoken`, an actor id from `ds_user_id` or `--actor-id`, and an LSD token. If LSD is not provided with `--lsd`, Gram automatically fetches Instagram home HTML to discover it before the live mutation. Headers include `cookie`, `x-csrftoken`, `x-fb-lsd`, `x-ig-app-id`, `user-agent`, `origin`, `referer`, and form content type. When available, `lsd`, `fb_dtsg`, and `jazoest` are also included as top-level form fields.

## Profile bio request details

`gram profile bio set` GETs `https://www.instagram.com/api/v1/accounts/edit/web_form_data/`, reads the `form_data` object, changes only `biography`, and POSTs form-encoded data to `https://www.instagram.com/api/v1/web/accounts/edit/`. Headers include `cookie`, `x-csrftoken`, `x-ig-app-id`, `x-requested-with`, `origin`, `referer`, `user-agent`, and form content type. Response parsing is limited to the initial form data needed to preserve existing editable fields; POST response JSON is not printed.

## Blocked mutation request details

`gram blocked block` POSTs to `https://www.instagram.com/web/friendships/{userId}/block/`. `gram blocked unblock` first loads `https://www.instagram.com/accounts/blocked_accounts/`, follows the blocked-accounts reloader to find the target row, then POSTs Bloks actions for `com.instagram.portable_settings.blocked_accounts.confirm_unblock_action_handler` and `com.instagram.portable_settings.blocked_accounts.unblock_action_handler`. Handle targets, with or without a leading `@`, are first resolved with `https://www.instagram.com/api/v1/users/web_profile_info/?username=<handle>` and then used as numeric user ids. Both commands require `--yes`, `sessionid`, and `csrftoken`. Headers include `cookie`, `x-csrftoken`, `x-ig-app-id`, `x-requested-with`, `origin`, `referer`, and `user-agent`. Response JSON and raw Bloks data are not printed.

## Blocked list request details

`gram blocked list` GETs `https://www.instagram.com/accounts/blocked_accounts/`, parses public bootstrap data, computes Meta-style async params such as `__dyn` plus Haste bitmaps such as `__csr`, `__hsdp`, `__hblp`, and `__sjsp`, then POSTs form-encoded data to `https://www.instagram.com/async/wbloks/fetch/?appid=com.instagram.portable_settings.privacy.blocked_accounts_v2&type=app&__bkv=<runtime-version>`. The first form body includes the computed params, an incremented `__req`, and `params={}`. If the entrypoint response embeds the known blocked-accounts reloader action, Gram makes a second form-encoded Bloks POST with the reloader app id, `type=action`, the same runtime WebBloks version id, and only the reloader params from that response. Gram does not hardcode captured `__bkv`, request-body values, cookies, CSRF tokens, `fb_dtsg`, `jazoest`, `lsd`, or raw response data. Response parsing keeps only safe identity fields and discards private contact fields, profile image URLs, cookies, tokens, and raw Bloks JSON.

## Relationship request details

`gram following` and `gram followers` require cookies containing at least `sessionid`. If `--user` is omitted, cookies must also contain `ds_user_id` so Gram can identify the default target account.

Numeric `--user` values go directly to the friendship endpoints. Handle values, with or without a leading `@`, are first resolved with `https://www.instagram.com/api/v1/users/web_profile_info/?username=<handle>` and then used as numeric user ids. When handle resolution provides a known profile total, limited list output prints `total` separately from `retrieved`; otherwise, listed output falls back to `count`. If a profile exists but relationship details are private, blocked, or inaccessible, Gram prints the relevant profile count for the command when available and a `details unavailable` line instead of `count: 0`.

The execution path uses GET-only friendship endpoints under `https://www.instagram.com/api/v1/friendships/{userId}/following/` or `/followers/`, with `count` and optional `max_id` query parameters for pagination. Headers include `accept`, `cookie`, `origin`, `referer`, `user-agent`, `x-ig-app-id`, `x-requested-with`, and `x-csrftoken` when available. Response parsing keeps only safe identity fields and discards private contact fields, profile image URLs, cookies, and tokens.

## Validation

```sh
pnpm exec vitest run tests/options.test.ts tests/program.test.ts tests/profileEdit.test.ts tests/blocking.test.ts
npm run typecheck
npm test
npm run build
npm run format:check
node dist/index.js --help
node dist/index.js help whoami
node dist/index.js help following
node dist/index.js help followers
node dist/index.js help profile
node dist/index.js help blocked
node dist/index.js note set "hello" --cookie-header "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session" --lsd fake-lsd --dry-run
swift build --package-path swift/DiaCookieBridge -c release
```

Never validate `gram note set` without `--dry-run` unless you intentionally want to update the live Instagram Note.
Never live-validate `gram profile bio set`, `gram blocked block`, or `gram blocked unblock` unless you intentionally want to mutate the logged-in Instagram account.
Do not live-validate `gram blocked list` casually with real cookies; it is read-only, but it still makes authenticated private-web requests.
