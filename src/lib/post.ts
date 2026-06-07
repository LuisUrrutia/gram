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
import {
  PRIVATE_WEB_BROWSER_HEADERS,
  buildPrivateWebHeaders,
  requestPrivateWebJson,
} from "./privateWebRuntime.js";
import {
  extractSafeMediaLinks,
  formatSafeMediaAuthor,
  formatSafeMediaCaption,
  formatSafeMediaLinks,
  formatSafeMediaMetrics,
  formatSafeMediaTimestamp,
  formatWrappedSafeMediaField,
  isSafeMediaRecord as isRecord,
  readSafeMediaEdgeCount as readEdgeCount,
  readSafeMediaIdentifier as readIdentifier,
  readSafeMediaNumber as readNumber,
  readSafeMediaAuthor,
  readSafeMediaCaption,
  readSafeMediaString as readString,
} from "./safeMediaPresentation.js";

const POST_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const POST_SHORTCODE_PATTERN = /^[A-Za-z0-9_-]+$/;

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
  const primary = await fetchPostRequest(input, shortcode, "primary");
  const parsedPrimary = parsePostResponse(primary);
  if (parsedPrimary !== undefined) {
    return parsedPrimary;
  }

  const fallback = await fetchPostRequest(input, shortcode, "fallback");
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
  return requestPrivateWebJson({
    endpoint: prepared.endpoint,
    method: prepared.method,
    headers: prepared.headers,
    body: prepared.body,
    fetchImpl: input.fetchImpl,
    failureMessage: "Instagram post GraphQL",
  });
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
  return buildPrivateWebHeaders({
    accept: "*/*",
    contentType: "application/x-www-form-urlencoded",
    cookieHeader: input.cookieHeader,
    origin: "https://www.instagram.com",
    referer: INSTAGRAM_HOME_URL,
    userAgent: input.userAgent ?? POST_USER_AGENT,
    tokens: input.tokens,
    appId: DEFAULT_IG_APP_ID,
    requestedWith: true,
    browserHeaders: {
      ...PRIVATE_WEB_BROWSER_HEADERS,
      "x-fb-friendly-name": fallback
        ? POST_FALLBACK_FRIENDLY_NAME
        : POST_FRIENDLY_NAME,
      "x-root-field-name": fallback
        ? POST_FALLBACK_ROOT_FIELD_NAME
        : POST_ROOT_FIELD_NAMES[0],
    },
  });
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
  const author = readSafeMediaAuthor(media.user ?? media.owner);
  const captionText = readSafeMediaCaption(media, {
    edgeField: "edge_media_to_caption",
  });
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
  return extractSafeMediaLinks(media, {
    includeGraphqlCarouselChildren: true,
    imageFallbacks: { displayResources: true, displayUrl: true },
    videoFallbacks: { videoUrl: true },
  });
}

function readMediaType(
  media: Record<string, unknown>,
): number | string | undefined {
  return readNumber(media, "media_type") ?? readString(media, "__typename");
}

function formatPostItem(post: PostItem, options: FormatPostOptions): string {
  const lines = [formatSafeMediaAuthor(post.author)];
  const caption = formatSafeMediaCaption(post.captionText, {
    fullCaption: options.fullCaption === true,
  });
  const metadata = formatPostMetadata(post);

  if (caption !== undefined) {
    lines.push(...formatWrappedSafeMediaField("caption: ", caption));
  }
  lines.push(`   link: ${formatPostLink(post)}`);
  if (options.mediaLinks === true) {
    lines.push(...formatSafeMediaLinks(post.mediaLinks));
  }
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  if (options.verbose === true) {
    lines.push(`   raw: ${formatPostRawMetadata(post)}`);
  }

  return lines.join("\n");
}

function formatPostLink(post: PostItem): string {
  const route = post.productType === "clips" ? "reel" : "p";
  return `https://www.instagram.com/${route}/${encodeURIComponent(post.code)}/`;
}

function formatPostMetadata(post: PostItem): string {
  return [
    post.productType ?? formatPostMediaType(post.mediaType),
    formatSafeMediaMetrics(post),
    formatSafeMediaTimestamp(post.takenAt),
  ]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .join(" | ");
}

function formatPostMediaType(
  mediaType: number | string | undefined,
): string | undefined {
  return mediaType === undefined ? undefined : `media_type: ${mediaType}`;
}

function formatPostRawMetadata(post: PostItem): string {
  return [
    post.id === undefined ? undefined : `id: ${post.id}`,
    `code: ${post.code}`,
  ]
    .filter((entry): entry is string => entry !== undefined)
    .join(" | ");
}

function isInstagramErrorEnvelope(
  value: unknown,
): value is { errors: unknown[] } {
  return (
    isRecord(value) && Array.isArray(value.errors) && value.errors.length > 0
  );
}
