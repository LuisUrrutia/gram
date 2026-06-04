import {
  DEFAULT_IG_APP_ID,
  DEFAULT_TIMELINE_DOC_ID,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT,
  TIMELINE_FRIENDLY_NAME,
  TIMELINE_ROOT_FIELD_NAME,
} from "./constants.js";
import {
  buildTimelineQueryBody,
  encodeTimelineQueryBody,
} from "./graphql/timelineQuery.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const TIMELINE_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

const TIMELINE_PAGE_SIZE = 12;
const TIMELINE_HOME_DOCUMENT_ACCEPT =
  "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";
const TIMELINE_HOME_JSON_SCRIPT_PATTERN =
  /<script\b[^>]*\btype=(?:"application\/json"|'application\/json')[^>]*>([\s\S]*?)<\/script>/gi;
const TIMELINE_CARD_SEPARATOR = "----------------------------------------";
const TIMELINE_CAPTION_PREVIEW_LENGTH = 280;
const TIMELINE_WRAP_WIDTH = 88;

const TIMELINE_BROWSER_HEADERS = {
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

export type TimelineSourceKind = "media" | "explore_story";

export type TimelineMediaLink = {
  kind: "image" | "video";
  url: string;
  width: number;
  height: number;
  carouselIndex?: number;
};

export type TimelineAuthor = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type TimelineItem = {
  id: string;
  code?: string;
  takenAt?: number;
  mediaType?: number;
  productType?: string;
  likeCount?: number;
  commentCount?: number;
  captionText?: string;
  author?: TimelineAuthor;
  mediaLinks?: TimelineMediaLink[];
  source: TimelineSourceKind;
};

export type TimelinePageInfo = {
  hasNextPage: boolean;
  endCursor?: string;
  hasPreviousPage?: boolean;
  startCursor?: string;
};

export type TimelineResult = {
  items: TimelineItem[];
  pageInfo: TimelinePageInfo;
};

export type FormatTimelineOptions = {
  fullCaptions?: boolean;
  mediaLinks?: boolean;
  verbose?: boolean;
};

type TimelineMediaCandidate = {
  url: string;
  width: number;
  height: number;
};

type TimelinePaginationQuery = {
  docId: string;
  friendlyName: string;
  variables: Record<string, unknown>;
};

export type FetchTimelineInput = {
  limit: number;
  cookieHeader: string;
  tokens: InstagramTokens;
  after?: string;
  docId?: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

type TimelinePage = {
  items: TimelineItem[];
  pageInfo: TimelinePageInfo;
  paginationQuery?: TimelinePaginationQuery;
};

type TimelineHomePageData = {
  connection?: Record<string, unknown>;
  paginationQuery?: TimelinePaginationQuery;
};

export async function fetchTimeline(
  input: FetchTimelineInput,
): Promise<TimelineResult> {
  validateTimelineInputs(input);

  const fetchImpl = input.fetchImpl ?? fetch;
  const items: TimelineItem[] = [];
  let after = input.after;
  let pageInfo: TimelinePageInfo = { hasNextPage: false };
  let paginationQuery: TimelinePaginationQuery | undefined;
  const startedFromHomepage = after === undefined;

  while (items.length < input.limit) {
    const isHomepagePage = after === undefined;
    const page = await fetchTimelinePage(
      input,
      after,
      fetchImpl,
      paginationQuery,
    );
    items.push(...page.items);
    pageInfo = page.pageInfo;

    if (isHomepagePage) {
      paginationQuery = page.paginationQuery;
    }

    if (
      !page.pageInfo.hasNextPage ||
      page.pageInfo.endCursor === undefined ||
      page.pageInfo.endCursor.length === 0
    ) {
      break;
    }
    after = page.pageInfo.endCursor;

    if (startedFromHomepage) {
      if (isHomepagePage && paginationQuery === undefined) {
        break;
      }
      if (!isHomepagePage) {
        break;
      }
    }
  }

  return {
    items: items.slice(0, input.limit),
    pageInfo,
  };
}

export function parseTimelinePage(body: unknown): TimelinePage {
  if (isInstagramErrorEnvelope(body)) {
    throw new Error("Instagram timeline GraphQL returned errors.");
  }

  const connection = readTimelineConnection(body);
  if (connection === undefined) {
    return { items: [], pageInfo: { hasNextPage: false } };
  }

  const rawEdges = Array.isArray(connection.edges) ? connection.edges : [];
  const items = rawEdges.flatMap((edge) => {
    const item = parseTimelineEdge(edge);
    return item === undefined ? [] : [item];
  });

  return {
    items,
    pageInfo: parseTimelinePageInfo(connection.page_info),
  };
}

export function formatTimeline(
  result: TimelineResult,
  options: FormatTimelineOptions = {},
): string {
  const postLabel = result.items.length === 1 ? "post" : "posts";
  const lines = [
    `timeline for current user - ${result.items.length} ${postLabel}`,
  ];

  if (result.items.length === 0) {
    return [...lines, "No timeline media found."].join("\n");
  }

  return [
    ...lines,
    "",
    result.items
      .map((item, index) => formatTimelineItem(item, index, options))
      .join(`\n\n${TIMELINE_CARD_SEPARATOR}\n\n`),
    ...formatTimelineNextPageHint(result.pageInfo),
  ].join("\n");
}

export function prepareTimelineRequest(input: {
  cookieHeader: string;
  tokens: InstagramTokens;
  first?: number;
  after?: string;
  docId?: string;
  paginationQuery?: TimelinePaginationQuery;
  userAgent?: string;
}): {
  endpoint: string;
  method: "POST";
  headers: Record<string, string>;
  body: URLSearchParams;
} {
  const body = buildTimelineRequestBody(input);

  return {
    endpoint: INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT,
    method: "POST",
    headers: buildTimelineHeaders(input),
    body: encodeTimelineQueryBody(body),
  };
}

function buildTimelineRequestBody(input: {
  first?: number;
  after?: string;
  docId?: string;
  paginationQuery?: TimelinePaginationQuery;
}) {
  const first = input.first ?? TIMELINE_PAGE_SIZE;
  if (input.paginationQuery === undefined) {
    return buildTimelineQueryBody({
      first,
      ...(input.after === undefined ? {} : { after: input.after }),
      docId: input.docId ?? DEFAULT_TIMELINE_DOC_ID,
    });
  }

  return {
    fb_api_caller_class: "RelayModern" as const,
    fb_api_req_friendly_name: input.paginationQuery.friendlyName,
    doc_id: input.docId ?? input.paginationQuery.docId,
    variables: JSON.stringify({
      ...input.paginationQuery.variables,
      before: null,
      first,
      last: null,
      variant: "home",
      ...(input.after === undefined ? {} : { after: input.after }),
    }),
  };
}

async function fetchTimelinePage(
  input: FetchTimelineInput,
  after: string | undefined,
  fetchImpl: typeof fetch,
  paginationQuery: TimelinePaginationQuery | undefined,
): Promise<TimelinePage> {
  if (after === undefined) {
    return fetchTimelineHomePage(input, fetchImpl);
  }

  const prepared = prepareTimelineRequest({
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    first: TIMELINE_PAGE_SIZE,
    after,
    ...(input.docId === undefined ? {} : { docId: input.docId }),
    ...(paginationQuery === undefined ? {} : { paginationQuery }),
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
  });
  const response = await fetchImpl(prepared.endpoint, {
    method: prepared.method,
    headers: prepared.headers,
    body: prepared.body,
  });

  if (!response.ok) {
    throw new Error(
      `Instagram timeline GraphQL failed with HTTP ${response.status}.`,
    );
  }

  const body: unknown = await response.json();
  if (isInstagramErrorEnvelope(body)) {
    throw new Error("Instagram timeline GraphQL returned errors.");
  }

  return parseTimelinePage(body);
}

async function fetchTimelineHomePage(
  input: FetchTimelineInput,
  fetchImpl: typeof fetch,
): Promise<TimelinePage> {
  const response = await fetchImpl(INSTAGRAM_HOME_URL, {
    method: "GET",
    headers: buildTimelineHomeHeaders(input),
  });

  if (!response.ok) {
    throw new Error(
      `Instagram timeline homepage failed with HTTP ${response.status}.`,
    );
  }

  return parseTimelineHomePageHtml(await response.text());
}

export function parseTimelineHomePageHtml(html: string): TimelinePage {
  const homePageData = extractTimelineHomePageData(html);
  if (homePageData.connection === undefined) {
    throw new Error(
      "Instagram timeline homepage did not expose a timeline connection.",
    );
  }

  const page = parseTimelinePage({
    data: {
      [TIMELINE_ROOT_FIELD_NAME]: homePageData.connection,
    },
  });

  return {
    ...page,
    ...(homePageData.paginationQuery === undefined
      ? {}
      : { paginationQuery: homePageData.paginationQuery }),
  };
}

function buildTimelineHeaders(input: {
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
}): Record<string, string> {
  return {
    accept: "*/*",
    "content-type": "application/x-www-form-urlencoded",
    cookie: input.cookieHeader,
    ...TIMELINE_BROWSER_HEADERS,
    origin: "https://www.instagram.com",
    referer: INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? TIMELINE_USER_AGENT,
    "x-fb-friendly-name": TIMELINE_FRIENDLY_NAME,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    "x-root-field-name": TIMELINE_ROOT_FIELD_NAME,
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
  };
}

function buildTimelineHomeHeaders(input: {
  cookieHeader: string;
  userAgent?: string;
}): Record<string, string> {
  return {
    accept: TIMELINE_HOME_DOCUMENT_ACCEPT,
    cookie: input.cookieHeader,
    referer: INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? TIMELINE_USER_AGENT,
    "sec-fetch-dest": "document",
    "sec-fetch-mode": "navigate",
    "sec-fetch-site": "none",
    "sec-fetch-user": "?1",
    "upgrade-insecure-requests": "1",
    "accept-language": "en-US,en;q=0.9",
  };
}

function validateTimelineInputs(input: FetchTimelineInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Timeline lookup requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Timeline lookup requires cookies containing sessionid.");
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new Error("Timeline lookup limit must be an integer from 1 to 100.");
  }
}

function readTimelineConnection(
  body: unknown,
): Record<string, unknown> | undefined {
  if (!isRecord(body) || !isRecord(body.data)) {
    return undefined;
  }
  const connection = body.data[TIMELINE_ROOT_FIELD_NAME];
  return isRecord(connection) ? connection : undefined;
}

function extractTimelineHomePageData(html: string): TimelineHomePageData {
  TIMELINE_HOME_JSON_SCRIPT_PATTERN.lastIndex = 0;
  const homePageData: TimelineHomePageData = {};

  for (const match of html.matchAll(TIMELINE_HOME_JSON_SCRIPT_PATTERN)) {
    const scriptText = match[1];
    if (scriptText === undefined) {
      continue;
    }

    const decodedText = decodeHtmlEntities(scriptText.trim());
    if (decodedText.length === 0) {
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(decodedText);
    } catch {
      continue;
    }

    if (homePageData.connection === undefined) {
      const connection = findTimelineConnection(parsed);
      if (connection !== undefined) {
        homePageData.connection = connection;
      }
    }

    if (homePageData.paginationQuery === undefined) {
      const paginationQuery = findTimelinePaginationQuery(parsed);
      if (paginationQuery !== undefined) {
        homePageData.paginationQuery = paginationQuery;
      }
    }

    if (
      homePageData.connection !== undefined &&
      homePageData.paginationQuery !== undefined
    ) {
      return homePageData;
    }
  }

  return homePageData;
}

function findTimelineConnection(
  value: unknown,
): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const connection = findTimelineConnection(entry);
      if (connection !== undefined) {
        return connection;
      }
    }
    return undefined;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  const directConnection = value[TIMELINE_ROOT_FIELD_NAME];
  if (isRecord(directConnection)) {
    return directConnection;
  }

  for (const child of Object.values(value)) {
    const connection = findTimelineConnection(child);
    if (connection !== undefined) {
      return connection;
    }
  }

  return undefined;
}

function findTimelinePaginationQuery(
  value: unknown,
): TimelinePaginationQuery | undefined {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const paginationQuery = findTimelinePaginationQuery(entry);
      if (paginationQuery !== undefined) {
        return paginationQuery;
      }
    }
    return undefined;
  }

  if (!isRecord(value)) {
    return undefined;
  }

  const docId = readIdentifier(value, ["queryID", "doc_id", "docId"]);
  const friendlyName =
    readString(value, "queryName") ??
    readString(value, "fb_api_req_friendly_name");
  const variables = isRecord(value.variables) ? value.variables : undefined;
  if (
    docId !== undefined &&
    friendlyName !== undefined &&
    variables !== undefined &&
    isTimelinePaginationVariables(variables)
  ) {
    return { docId, friendlyName, variables };
  }

  for (const child of Object.values(value)) {
    const paginationQuery = findTimelinePaginationQuery(child);
    if (paginationQuery !== undefined) {
      return paginationQuery;
    }
  }

  return undefined;
}

function isTimelinePaginationVariables(
  variables: Record<string, unknown>,
): boolean {
  const data = isRecord(variables.data) ? variables.data : undefined;
  return (
    readString(variables, "variant") === "home" &&
    readPositiveNumber(variables, "first") !== undefined &&
    data !== undefined &&
    readString(data, "device_id") !== undefined
  );
}

function decodeHtmlEntities(value: string): string {
  return value
    .replaceAll("&quot;", '"')
    .replaceAll("&#34;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("&#x2F;", "/")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function isInstagramErrorEnvelope(value: unknown): value is {
  errors: unknown[];
} {
  return (
    isRecord(value) && Array.isArray(value.errors) && value.errors.length > 0
  );
}

function parseTimelineEdge(edge: unknown): TimelineItem | undefined {
  if (!isRecord(edge) || !isRecord(edge.node)) {
    return undefined;
  }

  const media = isRecord(edge.node.media) ? edge.node.media : undefined;
  if (media !== undefined) {
    return parseTimelineMedia(media, "media");
  }

  const exploreStory = isRecord(edge.node.explore_story)
    ? edge.node.explore_story
    : undefined;
  if (exploreStory === undefined) {
    return undefined;
  }

  const exploreStoryMedia = isRecord(exploreStory.media)
    ? exploreStory.media
    : exploreStory;
  return parseTimelineMedia(exploreStoryMedia, "explore_story");
}

function parseTimelineMedia(
  media: Record<string, unknown>,
  source: TimelineSourceKind,
): TimelineItem | undefined {
  const id = readIdentifier(media, ["id", "pk"]);
  if (id === undefined) {
    return undefined;
  }

  const author = parseTimelineAuthor(media.user);
  const captionText = readCaptionText(media.caption);
  const code = readString(media, "code");
  const takenAt = readNumber(media, "taken_at");
  const mediaType = readNumber(media, "media_type");
  const productType = readString(media, "product_type");
  const likeCount = readNumber(media, "like_count");
  const commentCount = readNumber(media, "comment_count");
  const mediaLinks = parseTimelineMediaLinks(media);

  return {
    id,
    source,
    ...(code === undefined ? {} : { code }),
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

function parseTimelineMediaLinks(
  media: Record<string, unknown>,
): TimelineMediaLink[] {
  const carouselMedia = Array.isArray(media.carousel_media)
    ? media.carousel_media
    : [];

  if (carouselMedia.length > 0) {
    return carouselMedia.flatMap((entry, index) =>
      isRecord(entry) ? parseSingleTimelineMediaLinks(entry, index + 1) : [],
    );
  }

  return parseSingleTimelineMediaLinks(media);
}

function parseSingleTimelineMediaLinks(
  media: Record<string, unknown>,
  carouselIndex?: number,
): TimelineMediaLink[] {
  const imageVersions = isRecord(media.image_versions2)
    ? media.image_versions2
    : undefined;
  const imageCandidate =
    imageVersions === undefined
      ? undefined
      : readBestTimelineMediaCandidate(imageVersions.candidates);
  const videoCandidate = readBestTimelineMediaCandidate(media.video_versions);
  const links: TimelineMediaLink[] = [];

  if (imageCandidate !== undefined) {
    links.push({
      kind: "image",
      url: imageCandidate.url,
      width: imageCandidate.width,
      height: imageCandidate.height,
      ...(carouselIndex === undefined ? {} : { carouselIndex }),
    });
  }
  if (videoCandidate !== undefined) {
    links.push({
      kind: "video",
      url: videoCandidate.url,
      width: videoCandidate.width,
      height: videoCandidate.height,
      ...(carouselIndex === undefined ? {} : { carouselIndex }),
    });
  }

  return links;
}

function readBestTimelineMediaCandidate(
  value: unknown,
): TimelineMediaCandidate | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  let best: TimelineMediaCandidate | undefined;
  for (const candidate of value) {
    if (!isRecord(candidate)) {
      continue;
    }

    const url = readString(candidate, "url");
    const width = readPositiveNumber(candidate, "width");
    const height = readPositiveNumber(candidate, "height");
    if (url === undefined || width === undefined || height === undefined) {
      continue;
    }

    if (best === undefined || width * height > best.width * best.height) {
      best = { url, width, height };
    }
  }

  return best;
}

function parseTimelineAuthor(value: unknown): TimelineAuthor | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const userId = readIdentifier(value, ["id", "pk", "pk_id", "user_id"]);
  const username = readString(value, "username");
  if (userId === undefined || username === undefined) {
    return undefined;
  }

  const fullName = readString(value, "full_name");
  const isPrivate = readBoolean(value, "is_private");
  const isVerified = readBoolean(value, "is_verified");

  return {
    userId,
    username,
    ...(fullName === undefined ? {} : { fullName }),
    ...(isPrivate === undefined ? {} : { isPrivate }),
    ...(isVerified === undefined ? {} : { isVerified }),
  };
}

function parseTimelinePageInfo(value: unknown): TimelinePageInfo {
  if (!isRecord(value)) {
    return { hasNextPage: false };
  }

  const hasNextPage = readBoolean(value, "has_next_page") ?? false;
  const endCursor = readString(value, "end_cursor");
  const hasPreviousPage = readBoolean(value, "has_previous_page");
  const startCursor = readString(value, "start_cursor");

  return {
    hasNextPage,
    ...(endCursor === undefined ? {} : { endCursor }),
    ...(hasPreviousPage === undefined ? {} : { hasPreviousPage }),
    ...(startCursor === undefined ? {} : { startCursor }),
  };
}

function formatTimelineItem(
  item: TimelineItem,
  index: number,
  options: FormatTimelineOptions,
): string {
  const author = formatTimelineAuthor(item.author);
  const lines = [`${index + 1}. ${author}`];
  const caption = formatTimelineCaption(item.captionText, options);
  const link = formatTimelineLink(item);
  const metadata = formatTimelineMetadata(item);

  if (caption !== undefined) {
    lines.push(...formatWrappedField("caption: ", caption));
  }
  if (link !== undefined) {
    lines.push(`   link: ${link}`);
  }
  if (options.mediaLinks === true) {
    lines.push(...formatTimelineMediaLinks(item));
  }
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  if (options.verbose === true) {
    lines.push(`   raw: ${formatTimelineRawMetadata(item)}`);
  }

  return lines.join("\n");
}

function formatTimelineAuthor(author: TimelineAuthor | undefined): string {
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

function formatTimelineMetrics(item: TimelineItem): string {
  const metrics = [
    item.likeCount === undefined ? undefined : `likes: ${item.likeCount}`,
    item.commentCount === undefined
      ? undefined
      : `comments: ${item.commentCount}`,
  ].filter((metric): metric is string => metric !== undefined);
  return metrics.join(" | ");
}

function formatTimelineCaption(
  captionText: string | undefined,
  options: FormatTimelineOptions,
): string | undefined {
  if (captionText === undefined) {
    return undefined;
  }

  const normalized = captionText.replace(/\s+/g, " ").trim();
  if (
    options.fullCaptions === true ||
    normalized.length <= TIMELINE_CAPTION_PREVIEW_LENGTH
  ) {
    return normalized;
  }

  return `${normalized
    .slice(0, TIMELINE_CAPTION_PREVIEW_LENGTH - 3)
    .trimEnd()}...`;
}

function formatTimelineLink(item: TimelineItem): string | undefined {
  return item.code === undefined
    ? undefined
    : `https://www.instagram.com/p/${encodeURIComponent(item.code)}/`;
}

function formatTimelineMediaLinks(item: TimelineItem): string[] {
  if (item.mediaLinks === undefined || item.mediaLinks.length === 0) {
    return [];
  }

  return item.mediaLinks.map(
    (link) => `   ${formatTimelineMediaLinkLabel(link)}: ${link.url}`,
  );
}

function formatTimelineMediaLinkLabel(link: TimelineMediaLink): string {
  return link.carouselIndex === undefined
    ? `media ${link.kind}`
    : `carousel ${link.carouselIndex} ${link.kind}`;
}

function formatTimelineMetadata(item: TimelineItem): string {
  return [
    item.productType ?? formatTimelineSourceLabel(item.source),
    formatTimelineMetrics(item),
    formatTimelineTimestamp(item.takenAt),
  ]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .join(" | ");
}

function formatTimelineSourceLabel(source: TimelineSourceKind): string {
  return source === "explore_story" ? "explore" : "feed";
}

function formatTimelineTimestamp(
  takenAt: number | undefined,
): string | undefined {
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

function formatTimelineRawMetadata(item: TimelineItem): string {
  return [
    `id: ${item.id}`,
    item.code === undefined ? undefined : `code: ${item.code}`,
    `source: ${item.source}`,
  ]
    .filter((entry): entry is string => entry !== undefined)
    .join(" | ");
}

function formatTimelineNextPageHint(pageInfo: TimelinePageInfo): string[] {
  if (
    !pageInfo.hasNextPage ||
    pageInfo.endCursor === undefined ||
    pageInfo.endCursor.length === 0
  ) {
    return [];
  }

  return [
    "",
    "To get more timeline posts, run:",
    `  gram timeline --after ${formatShellArg(pageInfo.endCursor)}`,
  ];
}

function formatShellArg(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function formatWrappedField(prefix: string, value: string): string[] {
  const width = TIMELINE_WRAP_WIDTH - prefix.length - 3;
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

function readCaptionText(value: unknown): string | undefined {
  return isRecord(value) ? readString(value, "text") : undefined;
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
