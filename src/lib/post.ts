import {
  DEFAULT_IG_APP_ID,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT,
  POST_FALLBACK_FRIENDLY_NAME,
  POST_FALLBACK_ROOT_FIELD_NAME,
  POST_FRIENDLY_NAME,
  POST_ROOT_FIELD_NAMES,
} from "./constants.js";
import {
  buildPostFallbackQueryBody,
  buildPostQueryBody,
  encodePostQueryBody,
} from "./graphql/postQuery.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const POST_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const POST_CAPTION_PREVIEW_LENGTH = 280;
const POST_WRAP_WIDTH = 88;
const POST_SHORTCODE_PATTERN = /^[A-Za-z0-9_-]+$/;

const POST_BROWSER_HEADERS = {
  "accept-language": "en-US,en;q=0.9",
  priority: "u=1, i",
  "sec-ch-prefers-color-scheme": "dark",
  "sec-ch-ua": '"Not/A)Brand";v="99", "Chromium";v="148"',
  "sec-ch-ua-full-version-list":
    '"Not/A)Brand";v="99.0.0.0", "Chromium";v="148.0.7778.216"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-model": '""',
  "sec-ch-ua-platform": '"macOS"',
  "sec-ch-ua-platform-version": '"26.5.0"',
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
  "x-asbd-id": "359341",
  "x-ig-max-touch-points": "0",
  "x-ig-www-claim": "0",
} as const;

export type PostMediaLink = {
  kind: "image" | "video";
  url: string;
  width?: number;
  height?: number;
  carouselIndex?: number;
};

export type PostAuthor = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type PostItem = {
  id?: string;
  code: string;
  takenAt?: number;
  mediaType?: number | string;
  productType?: string;
  likeCount?: number;
  commentCount?: number;
  captionText?: string;
  author?: PostAuthor;
  mediaLinks?: PostMediaLink[];
};

export type FormatPostOptions = {
  fullCaption?: boolean;
  mediaLinks?: boolean;
  verbose?: boolean;
};

type PostMediaCandidate = {
  url: string;
  width?: number;
  height?: number;
};

export type FetchPostInput = {
  shortcodeOrUrl: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  docId?: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

type PostRequestKind = "primary" | "fallback";

export async function fetchPost(input: FetchPostInput): Promise<PostItem> {
  validatePostInputs(input);

  const shortcode = parsePostShortcode(input.shortcodeOrUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const primary = await fetchPostRequest(
    input,
    shortcode,
    "primary",
    fetchImpl,
  );
  const parsedPrimary = parsePostResponse(primary);
  if (parsedPrimary !== undefined) {
    return parsedPrimary;
  }

  const fallback = await fetchPostRequest(
    input,
    shortcode,
    "fallback",
    fetchImpl,
  );
  const parsedFallback = parsePostFallbackResponse(fallback, shortcode);
  if (parsedFallback !== undefined) {
    return parsedFallback;
  }

  throw new Error("Instagram post GraphQL did not return post media.");
}

export function parsePostShortcode(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error("Post shortcode or URL cannot be empty.");
  }

  const parsedUrl = parseInstagramPostUrl(trimmed);
  if (parsedUrl !== undefined) {
    return parsedUrl;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    throw new Error(
      "Instagram post URL must use /p/, /reel/, /reels/, or /tv/.",
    );
  }

  const shortcode = value.split(/[?#]/, 1)[0];
  if (shortcode === undefined || !POST_SHORTCODE_PATTERN.test(shortcode)) {
    throw new Error(
      "Post shortcode must be a raw shortcode or supported Instagram URL.",
    );
  }
  return shortcode;
}

export function parsePostResponse(body: unknown): PostItem | undefined {
  if (isInstagramErrorEnvelope(body)) {
    throw new Error("Instagram post GraphQL returned errors.");
  }

  const media = readPostMedia(body);
  return media === undefined ? undefined : parsePostMedia(media);
}

export function parsePostFallbackResponse(
  body: unknown,
  targetShortcode: string,
): PostItem | undefined {
  if (isInstagramErrorEnvelope(body)) {
    throw new Error("Instagram post GraphQL returned errors.");
  }

  const posts = readFallbackPostMedia(body)
    .map((media) => parsePostMedia(media))
    .filter((post): post is PostItem => post !== undefined);
  return posts.find((post) => post.code === targetShortcode) ?? posts[0];
}

export function preparePostRequest(input: {
  shortcode: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  docId?: string;
  userAgent?: string;
  fallback?: boolean;
}): {
  endpoint: string;
  method: "POST";
  headers: Record<string, string>;
  body: URLSearchParams;
} {
  const fallback = input.fallback === true;
  const body = fallback
    ? buildPostFallbackQueryBody({
        shortcode: input.shortcode,
        ...(input.docId === undefined ? {} : { docId: input.docId }),
      })
    : buildPostQueryBody({
        shortcode: input.shortcode,
        ...(input.docId === undefined ? {} : { docId: input.docId }),
      });

  return {
    endpoint: INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT,
    method: "POST",
    headers: buildPostHeaders(input, fallback),
    body: encodePostQueryBody(body),
  };
}

export function formatPost(
  post: PostItem | undefined,
  options: FormatPostOptions = {},
): string {
  if (post === undefined) {
    return "No post media found.";
  }

  return formatPostItem(post, options);
}

async function fetchPostRequest(
  input: FetchPostInput,
  shortcode: string,
  kind: PostRequestKind,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const prepared = preparePostRequest({
    shortcode,
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    ...(kind === "primary" && input.docId !== undefined
      ? { docId: input.docId }
      : {}),
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
    ...(kind === "fallback" ? { fallback: true } : {}),
  });
  const response = await fetchImpl(prepared.endpoint, {
    method: prepared.method,
    headers: prepared.headers,
    body: prepared.body,
  });

  if (!response.ok) {
    throw new Error(
      `Instagram post GraphQL failed with HTTP ${response.status}.`,
    );
  }

  return response.json();
}

function parseInstagramPostUrl(value: string): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }

  const hostname = url.hostname.toLowerCase();
  if (hostname !== "instagram.com" && hostname !== "www.instagram.com") {
    throw new Error("Post URL must be an Instagram URL.");
  }

  const segments = url.pathname
    .split("/")
    .filter((segment) => segment.length > 0);
  const route = segments[0];
  const shortcode = segments[1];
  if (
    (route === "p" ||
      route === "reel" ||
      route === "reels" ||
      route === "tv") &&
    shortcode !== undefined &&
    POST_SHORTCODE_PATTERN.test(shortcode)
  ) {
    return shortcode;
  }
  throw new Error("Instagram post URL must use /p/, /reel/, /reels/, or /tv/.");
}

function buildPostHeaders(
  input: {
    cookieHeader: string;
    tokens: InstagramTokens;
    userAgent?: string;
  },
  fallback: boolean,
): Record<string, string> {
  return {
    accept: "*/*",
    "content-type": "application/x-www-form-urlencoded",
    cookie: input.cookieHeader,
    ...POST_BROWSER_HEADERS,
    origin: "https://www.instagram.com",
    referer: INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? POST_USER_AGENT,
    "x-fb-friendly-name": fallback
      ? POST_FALLBACK_FRIENDLY_NAME
      : POST_FRIENDLY_NAME,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    "x-root-field-name": fallback
      ? POST_FALLBACK_ROOT_FIELD_NAME
      : POST_ROOT_FIELD_NAMES[0],
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
  };
}

function validatePostInputs(input: FetchPostInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Post lookup requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Post lookup requires cookies containing sessionid.");
  }
}

function readPostMedia(body: unknown): Record<string, unknown> | undefined {
  if (!isRecord(body) || !isRecord(body.data)) {
    return undefined;
  }

  for (const field of POST_ROOT_FIELD_NAMES) {
    const media = body.data[field];
    if (isRecord(media)) {
      return media;
    }
  }

  const fallbackMedia = readFallbackPostMedia(body);
  return fallbackMedia[0];
}

function readFallbackPostMedia(body: unknown): Record<string, unknown>[] {
  if (!isRecord(body) || !isRecord(body.data)) {
    return [];
  }

  const fallbackConnection = body.data[POST_FALLBACK_ROOT_FIELD_NAME];
  if (!isRecord(fallbackConnection)) {
    return [];
  }
  const edges = Array.isArray(fallbackConnection.edges)
    ? fallbackConnection.edges
    : [];
  return edges.flatMap((edge) => {
    const media = readFallbackEdgeMedia(edge);
    return media === undefined ? [] : [media];
  });
}

function readFallbackEdgeMedia(
  edge: unknown,
): Record<string, unknown> | undefined {
  if (!isRecord(edge) || !isRecord(edge.node)) {
    return undefined;
  }
  const media = edge.node.media;
  return isRecord(media) ? media : undefined;
}

function parsePostMedia(media: Record<string, unknown>): PostItem | undefined {
  const code = readIdentifier(media, ["code", "shortcode"]);
  if (code === undefined) {
    return undefined;
  }

  const id = readIdentifier(media, ["id", "pk"]);
  const author = parsePostAuthor(media.user ?? media.owner);
  const captionText = readPostCaption(media);
  const takenAt =
    readNumber(media, "taken_at") ?? readNumber(media, "taken_at_timestamp");
  const mediaType = readMediaType(media);
  const productType =
    readString(media, "product_type") ?? readString(media, "product_type_name");
  const likeCount =
    readNumber(media, "like_count") ??
    readEdgeCount(media.edge_media_preview_like);
  const commentCount =
    readNumber(media, "comment_count") ??
    readEdgeCount(media.edge_media_to_comment) ??
    readEdgeCount(media.edge_media_to_parent_comment);
  const mediaLinks = parsePostMediaLinks(media);

  return {
    code,
    ...(id === undefined ? {} : { id }),
    ...(takenAt === undefined ? {} : { takenAt }),
    ...(mediaType === undefined ? {} : { mediaType }),
    ...(productType === undefined ? {} : { productType }),
    ...(likeCount === undefined ? {} : { likeCount }),
    ...(commentCount === undefined ? {} : { commentCount }),
    ...(captionText === undefined ? {} : { captionText }),
    ...(author === undefined ? {} : { author }),
    ...(mediaLinks.length === 0 ? {} : { mediaLinks }),
  };
}

function parsePostMediaLinks(media: Record<string, unknown>): PostMediaLink[] {
  const carouselMedia = Array.isArray(media.carousel_media)
    ? media.carousel_media
    : readGraphqlCarouselChildren(media.edge_sidecar_to_children);

  if (carouselMedia.length > 0) {
    return carouselMedia.flatMap((entry, index) =>
      isRecord(entry) ? parseSinglePostMediaLinks(entry, index + 1) : [],
    );
  }

  return parseSinglePostMediaLinks(media);
}

function parseSinglePostMediaLinks(
  media: Record<string, unknown>,
  carouselIndex?: number,
): PostMediaLink[] {
  const imageCandidate = readBestPostImageCandidate(media);
  const videoCandidate = readBestPostVideoCandidate(media);
  const links: PostMediaLink[] = [];

  if (imageCandidate !== undefined) {
    links.push({
      kind: "image",
      url: imageCandidate.url,
      ...(imageCandidate.width === undefined
        ? {}
        : { width: imageCandidate.width }),
      ...(imageCandidate.height === undefined
        ? {}
        : { height: imageCandidate.height }),
      ...(carouselIndex === undefined ? {} : { carouselIndex }),
    });
  }
  if (videoCandidate !== undefined) {
    links.push({
      kind: "video",
      url: videoCandidate.url,
      ...(videoCandidate.width === undefined
        ? {}
        : { width: videoCandidate.width }),
      ...(videoCandidate.height === undefined
        ? {}
        : { height: videoCandidate.height }),
      ...(carouselIndex === undefined ? {} : { carouselIndex }),
    });
  }

  return links;
}

function readBestPostImageCandidate(
  media: Record<string, unknown>,
): PostMediaCandidate | undefined {
  const imageVersions = isRecord(media.image_versions2)
    ? media.image_versions2
    : undefined;
  const apiCandidate =
    imageVersions === undefined
      ? undefined
      : readBestMediaCandidate(imageVersions.candidates);
  if (apiCandidate !== undefined) {
    return apiCandidate;
  }

  const resourcesCandidate = readBestMediaCandidate(media.display_resources);
  if (resourcesCandidate !== undefined) {
    return resourcesCandidate;
  }

  const displayUrl = readString(media, "display_url");
  return displayUrl === undefined ? undefined : { url: displayUrl };
}

function readBestPostVideoCandidate(
  media: Record<string, unknown>,
): PostMediaCandidate | undefined {
  const apiCandidate = readBestMediaCandidate(media.video_versions);
  if (apiCandidate !== undefined) {
    return apiCandidate;
  }

  const videoUrl = readString(media, "video_url");
  return videoUrl === undefined ? undefined : { url: videoUrl };
}

function readBestMediaCandidate(
  value: unknown,
): PostMediaCandidate | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  let best: PostMediaCandidate | undefined;
  for (const candidate of value) {
    if (!isRecord(candidate)) {
      continue;
    }

    const url = readString(candidate, "url") ?? readString(candidate, "src");
    const width =
      readPositiveNumber(candidate, "width") ??
      readPositiveNumber(candidate, "config_width");
    const height =
      readPositiveNumber(candidate, "height") ??
      readPositiveNumber(candidate, "config_height");
    if (url === undefined) {
      continue;
    }

    if (
      best === undefined ||
      mediaArea(width, height) > mediaArea(best.width, best.height)
    ) {
      best = {
        url,
        ...(width === undefined ? {} : { width }),
        ...(height === undefined ? {} : { height }),
      };
    }
  }

  return best;
}

function readGraphqlCarouselChildren(value: unknown): unknown[] {
  if (!isRecord(value) || !Array.isArray(value.edges)) {
    return [];
  }
  return value.edges.flatMap((edge) => {
    if (!isRecord(edge) || !isRecord(edge.node)) {
      return [];
    }
    return [edge.node];
  });
}

function parsePostAuthor(value: unknown): PostAuthor | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const userId = readIdentifier(value, ["id", "pk", "pk_id", "user_id"]);
  const username = readString(value, "username");
  if (userId === undefined || username === undefined) {
    return undefined;
  }

  const fullName =
    readString(value, "full_name") ?? readString(value, "fullName");
  const isPrivate =
    readBoolean(value, "is_private") ?? readBoolean(value, "isPrivate");
  const isVerified =
    readBoolean(value, "is_verified") ?? readBoolean(value, "isVerified");

  return {
    userId,
    username,
    ...(fullName === undefined ? {} : { fullName }),
    ...(isPrivate === undefined ? {} : { isPrivate }),
    ...(isVerified === undefined ? {} : { isVerified }),
  };
}

function readPostCaption(media: Record<string, unknown>): string | undefined {
  const apiCaption = isRecord(media.caption)
    ? readString(media.caption, "text")
    : undefined;
  if (apiCaption !== undefined) {
    return apiCaption;
  }

  const edge = media.edge_media_to_caption;
  if (!isRecord(edge) || !Array.isArray(edge.edges)) {
    return undefined;
  }
  for (const entry of edge.edges) {
    if (!isRecord(entry) || !isRecord(entry.node)) {
      continue;
    }
    const text = readString(entry.node, "text");
    if (text !== undefined) {
      return text;
    }
  }
  return undefined;
}

function readMediaType(
  media: Record<string, unknown>,
): number | string | undefined {
  return readNumber(media, "media_type") ?? readString(media, "__typename");
}

function readEdgeCount(value: unknown): number | undefined {
  return isRecord(value) ? readNumber(value, "count") : undefined;
}

function mediaArea(
  width: number | undefined,
  height: number | undefined,
): number {
  return (width ?? 0) * (height ?? 0);
}

function formatPostItem(post: PostItem, options: FormatPostOptions): string {
  const lines = [formatPostAuthor(post.author)];
  const caption = formatPostCaption(post.captionText, options);
  const metadata = formatPostMetadata(post);

  if (caption !== undefined) {
    lines.push(...formatWrappedField("caption: ", caption));
  }
  lines.push(`   link: ${formatPostLink(post)}`);
  if (options.mediaLinks === true) {
    lines.push(...formatPostMediaLinks(post));
  }
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  if (options.verbose === true) {
    lines.push(`   raw: ${formatPostRawMetadata(post)}`);
  }

  return lines.join("\n");
}

function formatPostAuthor(author: PostAuthor | undefined): string {
  if (author === undefined) {
    return "@unknown";
  }

  const name =
    author.fullName === undefined || author.fullName.length === 0
      ? `@${author.username}`
      : `@${author.username} (${author.fullName})`;
  const markers = [
    author.isPrivate === true ? "[private]" : undefined,
    author.isVerified === true ? "[verified]" : undefined,
  ].filter((marker): marker is string => marker !== undefined);
  return markers.length === 0 ? name : `${name} ${markers.join(" ")}`;
}

function formatPostLink(post: PostItem): string {
  const route = post.productType === "clips" ? "reel" : "p";
  return `https://www.instagram.com/${route}/${encodeURIComponent(post.code)}/`;
}

function formatPostCaption(
  captionText: string | undefined,
  options: FormatPostOptions,
): string | undefined {
  if (captionText === undefined) {
    return undefined;
  }

  const normalized = captionText.replace(/\s+/g, " ").trim();
  if (
    options.fullCaption === true ||
    normalized.length <= POST_CAPTION_PREVIEW_LENGTH
  ) {
    return normalized;
  }

  return `${normalized.slice(0, POST_CAPTION_PREVIEW_LENGTH - 3).trimEnd()}...`;
}

function formatPostMediaLinks(post: PostItem): string[] {
  if (post.mediaLinks === undefined || post.mediaLinks.length === 0) {
    return [];
  }

  return post.mediaLinks.map(
    (link) => `   ${formatPostMediaLinkLabel(link)}: ${link.url}`,
  );
}

function formatPostMediaLinkLabel(link: PostMediaLink): string {
  return link.carouselIndex === undefined
    ? `media ${link.kind}`
    : `carousel ${link.carouselIndex} ${link.kind}`;
}

function formatPostMetadata(post: PostItem): string {
  return [
    post.productType ?? formatPostMediaType(post.mediaType),
    formatPostMetrics(post),
    formatPostTimestamp(post.takenAt),
  ]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .join(" | ");
}

function formatPostMetrics(post: PostItem): string {
  return [
    post.likeCount === undefined ? undefined : `likes: ${post.likeCount}`,
    post.commentCount === undefined
      ? undefined
      : `comments: ${post.commentCount}`,
  ]
    .filter((entry): entry is string => entry !== undefined)
    .join(" | ");
}

function formatPostMediaType(
  mediaType: number | string | undefined,
): string | undefined {
  return mediaType === undefined ? undefined : `media_type: ${mediaType}`;
}

function formatPostTimestamp(takenAt: number | undefined): string | undefined {
  if (takenAt === undefined) {
    return undefined;
  }

  const date = new Date(takenAt * 1000);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute} UTC`;
}

function formatPostRawMetadata(post: PostItem): string {
  return [
    post.id === undefined ? undefined : `id: ${post.id}`,
    `code: ${post.code}`,
  ]
    .filter((entry): entry is string => entry !== undefined)
    .join(" | ");
}

function formatWrappedField(prefix: string, value: string): string[] {
  const width = POST_WRAP_WIDTH - prefix.length - 3;
  return wrapText(value, width).map((line, index) =>
    index === 0
      ? `   ${prefix}${line}`
      : `   ${" ".repeat(prefix.length)}${line}`,
  );
}

function wrapText(value: string, width: number): string[] {
  const words = value.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (current.length === 0) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length > width) {
      lines.push(current);
      current = word;
      continue;
    }
    current = `${current} ${word}`;
  }

  if (current.length > 0) {
    lines.push(current);
  }

  return lines.length === 0 ? [""] : lines;
}

function isInstagramErrorEnvelope(
  value: unknown,
): value is { errors: unknown[] } {
  return (
    isRecord(value) && Array.isArray(value.errors) && value.errors.length > 0
  );
}

function readString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readNumber(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = record[field];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function readPositiveNumber(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = readNumber(record, field);
  return value === undefined || value <= 0 ? undefined : value;
}

function readBoolean(
  record: Record<string, unknown>,
  field: string,
): boolean | undefined {
  const value = record[field];
  return typeof value === "boolean" ? value : undefined;
}

function readIdentifier(
  record: Record<string, unknown>,
  fields: string[],
): string | undefined {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
