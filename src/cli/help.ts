import type { HelpTopic } from "./options.js";

export function helpText(topic?: HelpTopic): string {
  if (topic === "whoami") {
    return whoamiHelpText();
  }
  if (topic === "note") {
    return noteHelpText();
  }
  if (topic === "setup") {
    return setupHelpText();
  }
  if (topic === "following" || topic === "followers") {
    return relationshipHelpText(topic);
  }
  if (topic === "likers") {
    return likersHelpText();
  }
  if (topic === "timeline") {
    return timelineHelpText();
  }
  if (topic === "post") {
    return postHelpText();
  }
  if (topic === "comments") {
    return commentsHelpText();
  }
  if (topic === "replies") {
    return repliesHelpText();
  }
  if (topic === "profile") {
    return profileHelpText();
  }
  if (topic === "blocked") {
    return blockedHelpText();
  }

  return `gram

Usage:
  gram note set <text> [options]
  gram whoami [options]
  gram following [options]
  gram followers [options]
  gram likers <post-url-or-shortcode> [options]
  gram timeline [options]
  gram post <shortcode-or-url> [options]
  gram comments <media-id|post-url|shortcode> [options]
  gram replies <media-id|post-url|shortcode> <comment-id> [options]
  gram profile bio set <text> --yes [options]
  gram blocked list [options]
  gram blocked block <id|handle> --yes [options]
  gram blocked unblock <id|handle> --yes [options]
  gram setup [options]
  gram help [command]

Safety:
  gram note set sends the live Instagram Note mutation by default.
  Use --dry-run to preview without sending a request.
  Live sends auto-discover missing web tokens; dry-run never does.
  whoami only uses non-mutating Instagram GET requests.
  following/followers only use non-mutating Instagram GET requests.
  likers uses read-only Instagram web GraphQL requests and requires a post URL or shortcode.
  timeline uses read-only Instagram timeline requests and requires authenticated cookies containing sessionid.
  post uses read-only Instagram post GraphQL requests and requires authenticated cookies containing sessionid.
  comments uses read-only Instagram comments requests and requires authenticated cookies containing sessionid.
  replies uses read-only Instagram child comments requests and requires authenticated cookies containing sessionid.
  Private-web profile and blocked mutations require --yes and cookies containing sessionid plus csrftoken.
  blocked list is read-only but still requires authenticated cookies containing sessionid plus csrftoken.

Commands:
  note set <text>    Prepare or send an Instagram Note update
  whoami             Show the logged-in Instagram account
  following          List accounts the target user follows
  followers          List accounts following the target user
  likers             List accounts that liked one media item
  timeline           List safe fields from the logged-in home timeline
  post               Show safe details for one Instagram post or reel
  comments           List safe fields from a media comments page
  replies            List safe fields from a comment replies page
  profile bio set    Update the logged-in profile biography
  blocked list       List blocked accounts for the logged-in user
  blocked block      Block an Instagram user id or handle
  blocked unblock    Unblock an Instagram user id or handle
  setup              Detect and save the active Instagram cookie source
  help [command]     Show root or command-specific help

Cookie options for read-only commands and confirmed private-web mutations:
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function setupHelpText(): string {
  return `gram setup

Usage:
  gram setup [options]

Description:
  Detect a usable Instagram cookie source, validate it with a non-mutating whoami request,
  and save cookie-source metadata to the user config.

Options:
  --browser <chrome|arc|brave|safari|firefox>      Limit detection to one browser source
  --profile <name>                                Browser profile name
  -h, --help                                      Show this help`;
}

function noteHelpText(): string {
  return `gram note set

Usage:
  gram note set <text> [options]

Safety:
  gram note set sends the live Instagram Note mutation by default.
  Use --dry-run to preview without sending a request.
  Live sends auto-discover missing web tokens; dry-run never does.

Options:
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --actor-id <id>                                 Instagram actor id override
  --doc-id <id>                                   GraphQL doc_id override
  --lsd <token>                                   LSD token override
  --fb-dtsg <token>                               fb_dtsg token override
  --jazoest <token>                               jazoest token override
  --resolve-web-tokens                            Force live web-token discovery; ignored by dry-run
  --user-agent <ua>                               User-Agent override
  --dry-run                                       Preview the note request without sending it
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function whoamiHelpText(): string {
  return `gram whoami

Usage:
  gram whoami [options]

Description:
  Show the logged-in Instagram account using non-mutating GET requests.
  Requires cookies containing at least sessionid. Cookie and token values are never printed.

Options:
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function relationshipHelpText(kind: "following" | "followers"): string {
  const description =
    kind === "following"
      ? "List accounts the target user follows using non-mutating Instagram GET requests."
      : "List accounts following the target user using non-mutating Instagram GET requests.";
  const defaultTarget =
    "If --user is omitted, Gram uses ds_user_id from cookies as the target user.";

  return `gram ${kind}

Usage:
  gram ${kind} [options]

Description:
  ${description}
  ${defaultTarget}
  Numeric --user values go directly to friendships. Handles resolve through web_profile_info.
  Known profile totals are shown separately from retrieved results when available.
  Private, blocked, or inaccessible profiles may show the relevant profile count plus unavailable details.
  Output includes only safe identity fields and never prints raw cookies, tokens, email, phone, profile image URLs, or raw response JSON.

Options:
  --user <id|handle>                              Instagram user id or handle to inspect
  -n, --limit <count>                             Number of accounts to print, 1-100 (default: 20)
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
   INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function likersHelpText(): string {
  return `gram likers

Usage:
  gram likers <post-url-or-shortcode> [options]

Description:
  List safe identity fields for accounts that liked one Instagram media item.
  Requires authenticated cookies containing at least sessionid. csrftoken is sent when present.
  Accepts canonical https://www.instagram.com/p/<shortcode>/, /reel/<shortcode>/, /tv/<shortcode>/, or a bare shortcode.
  Long share-style URL tokens in supported Instagram post URLs are normalized to the canonical shortcode prefix.
  Gram uses Instagram's current /api/graphql doc_id likers transport with the numeric media PK.
  -n limits the number of likers displayed from the current response unless --all is used.
  --all requests the current doc_id likers response once and prints every parsed liker it returns.
  --after remains unsupported because this doc_id has no verified cursor. Bare long share tokens are rejected before network. Output includes only safe identity fields and never prints the post URL, shortcode, media PK, raw cookies, tokens, email, phone, profile image URLs, or raw response JSON.

Options:
  -n, --limit <count>                             Number of likers to print, 1-100 (default: 20)
  --after <cursor>                                Unsupported for likers; no verified doc_id cursor exists
  --all                                           Print every liker returned by one doc_id response
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function timelineHelpText(): string {
  return `gram timeline

Usage:
  gram timeline [options]

Description:
  List safe fields from the logged-in Instagram home timeline using read-only timeline requests.
  Requires authenticated cookies containing at least sessionid. csrftoken is sent when present.
  By default, timeline loads the homepage page plus one cursor page when Instagram exposes a next cursor.
  With --after, timeline starts from the cursor you provide instead of loading the homepage page.
  When another page is available, output ends with a next-page command using --after.
  Output is card-style by default: caption preview, post link when available, compact metrics, and no raw media ids or media CDN URLs.
  Output includes media and explore_story entries only, skips ads and unsupported feed units, and never prints raw cookies, tokens, email, phone, profile image URLs, or raw response JSON.

Options:
  -n, --limit <count>                             Number of timeline media to print, 1-100 (default: 20)
  --after <cursor>                                Start from a timeline cursor you provide
  --doc-id <id>                                   Timeline GraphQL doc_id override
  --full-captions                                 Print full captions instead of short previews
  --media-links                                   Print best-quality image/video URLs for each media item
  --verbose                                       Include raw media id, shortcode, and source for debugging
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function postHelpText(): string {
  return `gram post

Usage:
  gram post <shortcode-or-url> [options]

Description:
  Show safe details for one Instagram post, reel, reels, or tv URL using read-only GraphQL requests.
  Accepts raw shortcodes and Instagram URLs with /p/, /reel/, /reels/, or /tv/. Query strings and hashes are ignored.
  Requires authenticated cookies containing at least sessionid. csrftoken is sent when present.
  By default, output hides raw ids and media CDN URLs. Use --verbose for raw ids and --media-links for best image/video URLs.
  Output never prints raw cookies, tokens, email, phone, profile image URLs, raw response JSON, or raw private-web payloads.

Options:
  --doc-id <id>                                   Primary post GraphQL doc_id override
  --full-caption                                  Print full caption instead of a short preview
  --media-links                                   Print best-quality image/video URLs and carousel entries
  --verbose                                       Include raw post id and shortcode for debugging
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function commentsHelpText(): string {
  return `gram comments

Usage:
  gram comments <media-id|post-url|shortcode> [options]

Description:
  List safe fields from an Instagram media comments page using read-only comments requests.
  The target can be a numeric media id, a bare shortcode, or an Instagram /p/, /reel/, or /tv/ URL.
  Shortcodes and post URLs resolve locally without network calls before fetching comments.
  Requires authenticated cookies containing at least sessionid. csrftoken is sent when present.
  When another page is available, output ends with a next-page command using --min-id or --max-id.
  With --all, Gram follows headload and tail cursors until comments are exhausted and ignores --limit as the stop condition.
  Output includes safe comment text, safe author identity, safe caption text, compact metrics, and never prints raw cookies, tokens, email, phone, profile image URLs, raw response JSON, or raw private-web payloads.

Options:
  -n, --limit <count>                             Number of comments to print, 1-100 (default: 20)
  --all                                           Follow comment cursors until exhausted
  --page-size <count>                             Private-web count parameter for each request, 1-100 (default: 12, or 50 with --all)
  --min-id <cursor>                               Start from a headload comments cursor
  --max-id <cursor>                               Start from a tail comments cursor
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function repliesHelpText(): string {
  return `gram replies

Usage:
  gram replies <media-id|post-url|shortcode> <comment-id> [options]

Description:
  List safe fields from an Instagram comment replies page using read-only child comments requests.
  The target can be a numeric media id, a bare shortcode, or an Instagram /p/, /reel/, or /tv/ URL.
  Shortcodes and post URLs resolve locally without network calls before fetching replies.
  The comment id must be the parent comment's id or pk.
  Requires authenticated cookies containing at least sessionid. csrftoken is sent when present.
  When another page is available, output ends with a next-page command using --min-id.
  With --all, Gram keeps following head child cursors until replies are exhausted and ignores --limit as the stop condition.
  Output includes safe parent comment fields and safe reply fields only, and never prints raw cookies, tokens, email, phone, profile image URLs, raw response JSON, or raw private-web payloads.

Options:
  -n, --limit <count>                             Number of replies to print, 1-100 (default: 20)
  --all                                           Follow reply cursors until exhausted
  --page-size <count>                             Private-web count parameter for each request, 1-100 (default: 12, or 50 with --all)
  --min-id <cursor>                               Start from a child comment cursor
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function profileHelpText(): string {
  return `gram profile bio set

Usage:
  gram profile bio set <text> --yes [options]

Description:
  Update the logged-in Instagram profile biography using private-web profile edit endpoints.
  Gram fetches the current editable profile form data, changes only biography, and submits the form-encoded edit request.
  This is a mutating command: --yes is required, and cookies must contain sessionid plus csrftoken.
  Output never prints raw cookies, tokens, response JSON, email, phone, profile image URLs, or the new bio text.

Options:
  --yes                                             Confirm the mutating profile bio update
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}

function blockedHelpText(): string {
  return `gram blocked

Usage:
  gram blocked list [options]
  gram blocked block <id|handle> --yes [options]
  gram blocked unblock <id|handle> --yes [options]

  Description:
  List blocked accounts for the logged-in user using the read-only Bloks settings endpoint.
  Gram fetches the blocked-accounts page, parses public bootstrap data, computes Meta-style async params and Haste bitmaps in Node, posts the Bloks request, then follows the embedded blocked-accounts reloader when the first response is only a shell.
  Block an Instagram user id or handle using the private-web friendship POST endpoint.
  Unblock loads the blocked-list Bloks runtime, then posts the confirm and final unblock action handlers.
  Numeric block targets go directly to friendship POST. Handles resolve through web_profile_info first.
  Block/unblock are mutating commands: --yes is required. List is read-only and does not require --yes.
  All blocked commands require cookies containing sessionid plus csrftoken.
  GraphQL block/unblock is intentionally out of scope.
  Output never prints raw cookies, tokens, raw Bloks response JSON, email, phone, or profile image URLs.

Options:
  --yes                                             Confirm block/unblock only
  --browser <chrome|arc|brave|safari|firefox>      Load cookies from a browser source
  --profile <name>                                Browser profile name
  --cookie-header <header>                        Manual Cookie header (never printed)
  --user-agent <ua>                               User-Agent override
  -h, --help                                      Show this help

Environment:
  INSTAGRAM_COOKIE_HEADER                         Manual Cookie header fallback`;
}
