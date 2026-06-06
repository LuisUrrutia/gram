# Gram

Gram is a TypeScript ESM CLI for working with the Instagram account you are already logged into. It can show account details, list relationships, read the home timeline, inspect one post or reel, manage blocked accounts, set a Note, and update the profile bio.

The package is `@luisurrutia/gram`, marked `private: true`, and requires Node `>=22`. When built, linked, or installed from this repo, it exposes the `gram` bin from `dist/index.js`.

## What it does

- Reads the logged-in account with `whoami`.
- Lists following and followers for the current account or a target user.
- Prints safe fields from the logged-in home timeline.
- Prints safe details for one Instagram post or reel.
- Lists blocked accounts for the logged-in user.
- Sets an Instagram Note, with `--dry-run` available for previews.
- Updates the profile bio, blocks users, and unblocks users only after `--yes` confirmation.
- Loads cookies from Chrome, Arc, Brave, Safari, Firefox, a manual Cookie header, an environment variable, or saved config.

## Install and build

This repo is private. Install and run it from a checkout.

```sh
npm install --package-lock=false
npm run build
```

After a build, run the compiled CLI directly:

```sh
node dist/index.js help
node dist/index.js whoami --browser chrome
```

During development, run the source entry with `npm run dev --`:

```sh
npm run dev -- help
npm run dev -- note set "gm" --browser chrome --dry-run
```

The examples below use `gram` because that is the bin name after the package is built and linked or installed from this repo.

## Safety and privacy

- `gram note set` sends a live mutation by default. Use `--dry-run` first unless you already mean to update the Note.
- `gram profile bio set`, `gram blocked block`, and `gram blocked unblock` require `--yes`.
- Read-only commands are `whoami`, `following`, `followers`, `timeline`, `post`, and `blocked list`.
- `blocked list` is read-only, but it still makes authenticated private-web requests.
- Gram does not print raw cookies, session IDs, CSRF tokens, LSD tokens, `fb_dtsg`, `jazoest`, email, phone number, profile image URLs, raw response JSON, or raw private-web payloads.
- Output keeps safe identity fields such as username, display name, user ID, and private or verified markers.
- Treat `--verbose`, `--media-links`, and live cursor output as sensitive enough that you should not share it casually.

Use Gram only with accounts you control, and assume private-web behavior can change without notice.

## Quick Start

Save a cookie source, then check which account Gram can see:

```sh
gram setup --browser chrome
gram whoami
```

Preview a Note without sending it:

```sh
gram note set "gm" --dry-run
```

Read relationship or timeline data:

```sh
gram following -n 20
gram followers --user <handle> -n 20
gram timeline -n 20
gram post <shortcode-or-url>
```

See blocked accounts:

```sh
gram blocked list
```

## Common Workflows

Set up a browser cookie source once:

```sh
gram setup
gram setup --browser chrome --profile "Default"
```

Inspect the current account and its relationships:

```sh
gram whoami
gram following -n 50
gram followers --user <id-or-handle> -n 50
```

Read the home timeline, then continue with the cursor Gram prints when another page is available:

```sh
gram timeline -n 20
gram timeline --after '<cursor-from-previous-output>'
```

Inspect one post or reel without printing media CDN URLs by default:

```sh
gram post <shortcode-or-url>
gram post https://www.instagram.com/reel/<shortcode>/ --media-links
```

Preview a Note first. Remove `--dry-run` only when you mean to update the live Instagram Note:

```sh
gram note set "working on it" --dry-run
```

Run confirmed account changes only when you intend to mutate the logged-in account:

```sh
gram profile bio set "new bio text" --yes
gram blocked block <id-or-handle> --yes
gram blocked unblock <id-or-handle> --yes
```

## Command Reference

```sh
gram setup [options]
gram whoami [options]
gram following [options]
gram followers [options]
gram timeline [options]
gram post <shortcode-or-url> [options]
gram note set <text> [options]
gram profile bio set <text> --yes [options]
gram blocked list [options]
gram blocked block <id|handle> --yes [options]
gram blocked unblock <id|handle> --yes [options]
gram help [command]
```

### `gram setup`

Detects a usable Instagram cookie source, validates it with a non-mutating `whoami` request, and saves cookie-source metadata. It does not save raw cookies or web tokens.

Useful options:

- `--browser <chrome|arc|brave|safari|firefox>`
- `--profile <name>`

### `gram whoami`

Shows the logged-in Instagram account using non-mutating requests. It requires cookies containing at least `sessionid`.

Useful options:

- `--browser <chrome|arc|brave|safari|firefox>`
- `--profile <name>`
- `--cookie-header <header>`
- `--user-agent <ua>`

### `gram following` and `gram followers`

Lists accounts a target user follows, or accounts following a target user. If `--user` is omitted, Gram uses `ds_user_id` from cookies. Numeric IDs are used directly. Handles, with or without `@`, are resolved first.

Useful options:

- `--user <id|handle>`
- `-n, --limit <count>` from 1 to 100, default 20
- Common cookie options such as `--browser`, `--profile`, `--cookie-header`, and `--user-agent`

### `gram timeline`

Lists safe fields from the logged-in home timeline. By default it hides raw media IDs and media CDN URLs. If another page is available, Gram prints a follow-up `gram timeline --after ...` command.

Useful options:

- `-n, --limit <count>` from 1 to 100, default 20
- `--after <cursor>`
- `--doc-id <id>`
- `--full-captions`
- `--media-links`
- `--verbose`
- Common cookie options such as `--browser`, `--profile`, `--cookie-header`, and `--user-agent`

### `gram post`

Shows safe fields for one Instagram post or reel. It accepts a raw shortcode or an Instagram URL with `/p/`, `/reel/`, `/reels/`, or `/tv/`; query strings and hashes are ignored. By default it hides raw media IDs and media CDN URLs.

Useful options:

- `--doc-id <id>`
- `--full-caption`
- `--media-links`
- `--verbose`
- Common cookie options such as `--browser`, `--profile`, `--cookie-header`, and `--user-agent`

### `gram note set`

Sets the active Instagram Note. This command sends a live mutation by default when valid credentials and tokens are available. Use `--dry-run` to preview without sending.

Useful options:

- `--dry-run`
- `--browser <chrome|arc|brave|safari|firefox>`
- `--profile <name>`
- `--cookie-header <header>`
- `--actor-id <id>`
- `--doc-id <id>`
- `--lsd <token>`
- `--fb-dtsg <token>`
- `--jazoest <token>`
- `--resolve-web-tokens`
- `--user-agent <ua>`

Dry runs do not fetch Instagram home HTML or resolve web tokens. Live sends can discover missing web tokens before the mutation.

### `gram profile bio set`

Updates the logged-in profile biography. This is a mutating command and requires `--yes` plus cookies containing `sessionid` and `csrftoken`.

Useful options:

- `--yes`
- Common cookie options such as `--browser`, `--profile`, `--cookie-header`, and `--user-agent`

### `gram blocked list`

Lists blocked accounts for the logged-in user. This command is read-only, but it still makes authenticated private-web requests and requires cookies containing `sessionid` and `csrftoken`.

Useful options:

- Common cookie options such as `--browser`, `--profile`, `--cookie-header`, and `--user-agent`

### `gram blocked block` and `gram blocked unblock`

Blocks or unblocks an Instagram user ID or handle. These are mutating commands and require `--yes` plus cookies containing `sessionid` and `csrftoken`.

Useful options:

- `--yes`
- Common cookie options such as `--browser`, `--profile`, `--cookie-header`, and `--user-agent`

## Cookies and config

Gram can get cookies from these sources:

- Browser cookies with `--browser <chrome|arc|brave|safari|firefox>`.
- Browser profiles with `--profile <name>` where supported.
- Manual cookies with `--cookie-header <header>`.
- Manual cookies from `INSTAGRAM_COOKIE_HEADER`.
- Saved config from `gram setup`.

Saved config lives at `$XDG_CONFIG_HOME/gram/config.json`. If `XDG_CONFIG_HOME` is not set, Gram uses `~/.config/gram/config.json`.

The config stores cookie-source metadata, not raw cookies:

```json
{
  "cookies": {
    "browser": "chrome",
    "profile": "Default"
  }
}
```

Cookie source precedence is:

1. `--cookie-header`
2. `INSTAGRAM_COOKIE_HEADER`
3. Explicit browser flags such as `--browser` and `--profile`
4. Saved user config
5. An error asking you to pass cookies, choose a browser source, or run `gram setup`

## Development and validation

Useful local checks:

```sh
npm run typecheck
npm test
npm run build
npm run format:check
node dist/index.js --help
node dist/index.js help whoami
node dist/index.js note set "hello" --cookie-header "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session" --lsd fake-lsd --dry-run
```

Do not validate `gram note set` without `--dry-run` unless you intend to update the live Instagram Note. Do not live-validate `profile bio set`, `blocked block`, or `blocked unblock` unless you intend to mutate the logged-in account. Avoid casual live validation of `blocked list`; it is read-only, but it still uses authenticated private-web requests.

## Technical docs

Implementation details, request flows, parser notes, and lower-level protocol behavior belong in [docs/README.md](docs/README.md).
