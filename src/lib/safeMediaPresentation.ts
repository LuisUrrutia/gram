const SAFE_MEDIA_CAPTION_PREVIEW_LENGTH = 280;
const SAFE_MEDIA_WRAP_WIDTH = 88;

const SAFE_MEDIA_TYPE_LABELS = new Map<number | string, string>([
  [1, "image"],
  [2, "video"],
  [8, "carousel"],
  ["GraphImage", "image"],
  ["XDTGraphImage", "image"],
  ["GraphVideo", "video"],
  ["XDTGraphVideo", "video"],
  ["GraphSidecar", "carousel"],
  ["XDTGraphSidecar", "carousel"],
]);

export type SafeMediaAuthor = {
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type SafeMediaLink = {
  kind: "image" | "video";
  url: string;
  width?: number;
  height?: number;
  carouselIndex?: number;
};

export type SafeMediaAuthorDetails = SafeMediaAuthor & {
  userId: string;
};

export type SafeMediaCandidate = {
  url: string;
  width?: number;
  height?: number;
};

export type SafeMediaLinkWithDimensions = SafeMediaLink & {
  width: number;
  height: number;
};

type SafeMediaLinkExtractionOptions = {
  includeGraphqlCarouselChildren?: boolean;
  imageFallbacks?: {
    displayResources?: boolean;
    displayUrl?: boolean;
  };
  videoFallbacks?: {
    videoUrl?: boolean;
  };
};

type SafeMediaCandidateOptions = {
  requireDimensions?: boolean;
  urlFields?: readonly string[];
  widthFields?: readonly string[];
  heightFields?: readonly string[];
};

export type SafeMediaMetrics = {
  likeCount?: number;
  commentCount?: number;
};

export function formatSafeMediaAuthor(
  author: SafeMediaAuthor | undefined,
): string {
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

export function formatSafeMediaCaption(
  captionText: string | undefined,
  options: { fullCaption: boolean },
): string | undefined {
  if (captionText === undefined) {
    return undefined;
  }

  const normalized = normalizeSafeMediaText(captionText);
  if (
    options.fullCaption ||
    normalized.length <= SAFE_MEDIA_CAPTION_PREVIEW_LENGTH
  ) {
    return normalized;
  }

  return `${normalized
    .slice(0, SAFE_MEDIA_CAPTION_PREVIEW_LENGTH - 3)
    .trimEnd()}...`;
}

export function formatSafeMediaLinks(
  mediaLinks: readonly SafeMediaLink[] | undefined,
): string[] {
  if (mediaLinks === undefined || mediaLinks.length === 0) {
    return [];
  }

  return mediaLinks.map(
    (link) => `   ${formatSafeMediaLinkLabel(link)}: ${link.url}`,
  );
}

export function formatSafeMediaMetrics(metrics: SafeMediaMetrics): string {
  return [
    metrics.likeCount === undefined ? undefined : `likes: ${metrics.likeCount}`,
    metrics.commentCount === undefined
      ? undefined
      : `comments: ${metrics.commentCount}`,
  ]
    .filter((entry): entry is string => entry !== undefined)
    .join(" | ");
}

export function formatSafeMediaTimestamp(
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

export function formatSafeMediaType(
  mediaType: number | string | undefined,
): string | undefined {
  if (mediaType === undefined) {
    return undefined;
  }

  const knownLabel = SAFE_MEDIA_TYPE_LABELS.get(mediaType);
  if (knownLabel !== undefined) {
    return knownLabel;
  }

  if (typeof mediaType === "number") {
    return `media type ${mediaType}`;
  }

  const normalized = mediaType.trim();
  if (normalized.length === 0) {
    return undefined;
  }

  return (
    SAFE_MEDIA_TYPE_LABELS.get(normalized) ?? humanizeGraphMediaType(normalized)
  );
}

export function formatWrappedSafeMediaField(
  prefix: string,
  value: string,
): string[] {
  const width = SAFE_MEDIA_WRAP_WIDTH - prefix.length - 3;
  return wrapSafeMediaText(value, width).map((line, index) =>
    index === 0
      ? `   ${prefix}${line}`
      : `   ${" ".repeat(prefix.length)}${line}`,
  );
}

function formatSafeMediaLinkLabel(link: SafeMediaLink): string {
  return link.carouselIndex === undefined
    ? `media ${link.kind}`
    : `carousel ${link.carouselIndex} ${link.kind}`;
}

function humanizeGraphMediaType(value: string): string {
  const withoutPrivateWebPrefix = value
    .replace(/^XDTGraph/, "")
    .replace(/^Graph/, "");
  const words = withoutPrivateWebPrefix
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();

  return words.length === 0 ? value : words;
}

function normalizeSafeMediaText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function wrapSafeMediaText(value: string, width: number): string[] {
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

export function readSafeMediaAuthor(
  value: unknown,
): SafeMediaAuthorDetails | undefined {
  if (!isSafeMediaRecord(value)) {
    return undefined;
  }

  const userId = readSafeMediaIdentifier(value, [
    "id",
    "pk",
    "pk_id",
    "user_id",
  ]);
  const username = readSafeMediaString(value, "username");
  if (userId === undefined || username === undefined) {
    return undefined;
  }

  const fullName =
    readSafeMediaString(value, "full_name") ??
    readSafeMediaString(value, "fullName");
  const isPrivate =
    readSafeMediaBoolean(value, "is_private") ??
    readSafeMediaBoolean(value, "isPrivate");
  const isVerified =
    readSafeMediaBoolean(value, "is_verified") ??
    readSafeMediaBoolean(value, "isVerified");

  return {
    userId,
    username,
    ...(fullName === undefined ? {} : { fullName }),
    ...(isPrivate === undefined ? {} : { isPrivate }),
    ...(isVerified === undefined ? {} : { isVerified }),
  };
}

export function readSafeMediaCaption(
  media: Record<string, unknown>,
  options: { edgeField?: string } = {},
): string | undefined {
  const caption = isSafeMediaRecord(media.caption)
    ? readSafeMediaString(media.caption, "text")
    : undefined;
  if (caption !== undefined) {
    return caption;
  }

  if (options.edgeField === undefined) {
    return undefined;
  }

  const edge = media[options.edgeField];
  if (!isSafeMediaRecord(edge) || !Array.isArray(edge.edges)) {
    return undefined;
  }

  for (const entry of edge.edges) {
    if (!isSafeMediaRecord(entry) || !isSafeMediaRecord(entry.node)) {
      continue;
    }
    const text = readSafeMediaString(entry.node, "text");
    if (text !== undefined) {
      return text;
    }
  }

  return undefined;
}

export function extractSafeMediaLinks(
  media: Record<string, unknown>,
  options: SafeMediaLinkExtractionOptions & { requireDimensions: true },
): SafeMediaLinkWithDimensions[];
export function extractSafeMediaLinks(
  media: Record<string, unknown>,
  options?: SafeMediaLinkExtractionOptions & { requireDimensions?: false },
): SafeMediaLink[];
export function extractSafeMediaLinks(
  media: Record<string, unknown>,
  options: SafeMediaLinkExtractionOptions & {
    requireDimensions?: boolean;
  } = {},
): SafeMediaLink[] {
  const carouselMedia = readSafeCarouselMedia(media, options);
  if (carouselMedia.length > 0) {
    return carouselMedia.flatMap((entry, index) =>
      extractSingleSafeMediaLinks(entry, index + 1, options),
    );
  }

  return extractSingleSafeMediaLinks(media, undefined, options);
}

export function readBestSafeMediaCandidate(
  value: unknown,
  options: SafeMediaCandidateOptions = {},
): SafeMediaCandidate | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const urlFields = options.urlFields ?? ["url", "src"];
  const widthFields = options.widthFields ?? ["width", "config_width"];
  const heightFields = options.heightFields ?? ["height", "config_height"];
  let best: SafeMediaCandidate | undefined;

  for (const candidate of value) {
    if (!isSafeMediaRecord(candidate)) {
      continue;
    }

    const url = readFirstSafeMediaString(candidate, urlFields);
    const width = readFirstSafeMediaPositiveNumber(candidate, widthFields);
    const height = readFirstSafeMediaPositiveNumber(candidate, heightFields);
    if (
      url === undefined ||
      (options.requireDimensions === true &&
        (width === undefined || height === undefined))
    ) {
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

export function readSafeMediaEdgeCount(value: unknown): number | undefined {
  return isSafeMediaRecord(value)
    ? readSafeMediaNumber(value, "count")
    : undefined;
}

export function readSafeMediaString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function readSafeMediaNumber(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = record[field];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function readSafeMediaPositiveNumber(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = readSafeMediaNumber(record, field);
  return value === undefined || value <= 0 ? undefined : value;
}

export function readSafeMediaBoolean(
  record: Record<string, unknown>,
  field: string,
): boolean | undefined {
  const value = record[field];
  return typeof value === "boolean" ? value : undefined;
}

export function readSafeMediaIdentifier(
  record: Record<string, unknown>,
  fields: readonly string[],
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

export function isSafeMediaRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSafeCarouselMedia(
  media: Record<string, unknown>,
  options: SafeMediaLinkExtractionOptions,
): Record<string, unknown>[] {
  if (Array.isArray(media.carousel_media)) {
    return media.carousel_media.filter(isSafeMediaRecord);
  }

  if (options.includeGraphqlCarouselChildren !== true) {
    return [];
  }

  const edge = media.edge_sidecar_to_children;
  if (!isSafeMediaRecord(edge) || !Array.isArray(edge.edges)) {
    return [];
  }

  return edge.edges.flatMap((entry) => {
    if (!isSafeMediaRecord(entry) || !isSafeMediaRecord(entry.node)) {
      return [];
    }
    return [entry.node];
  });
}

function extractSingleSafeMediaLinks(
  media: Record<string, unknown>,
  carouselIndex: number | undefined,
  options: SafeMediaLinkExtractionOptions & { requireDimensions?: boolean },
): SafeMediaLink[] {
  const imageCandidate = readBestSafeImageCandidate(media, options);
  const videoCandidate = readBestSafeVideoCandidate(media, options);
  const links: SafeMediaLink[] = [];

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

function readBestSafeImageCandidate(
  media: Record<string, unknown>,
  options: SafeMediaLinkExtractionOptions & { requireDimensions?: boolean },
): SafeMediaCandidate | undefined {
  const imageVersions = isSafeMediaRecord(media.image_versions2)
    ? media.image_versions2
    : undefined;
  const apiCandidate =
    imageVersions === undefined
      ? undefined
      : readBestSafeMediaCandidate(imageVersions.candidates, {
          requireDimensions: options.requireDimensions === true,
          urlFields: ["url"],
          widthFields: ["width"],
          heightFields: ["height"],
        });
  if (apiCandidate !== undefined) {
    return apiCandidate;
  }

  if (options.imageFallbacks?.displayResources === true) {
    const resourcesCandidate = readBestSafeMediaCandidate(
      media.display_resources,
      {
        requireDimensions: options.requireDimensions === true,
        urlFields: ["src"],
        widthFields: ["config_width"],
        heightFields: ["config_height"],
      },
    );
    if (resourcesCandidate !== undefined) {
      return resourcesCandidate;
    }
  }

  if (options.imageFallbacks?.displayUrl !== true) {
    return undefined;
  }

  const displayUrl = readSafeMediaString(media, "display_url");
  return displayUrl === undefined || options.requireDimensions === true
    ? undefined
    : { url: displayUrl };
}

function readBestSafeVideoCandidate(
  media: Record<string, unknown>,
  options: SafeMediaLinkExtractionOptions & { requireDimensions?: boolean },
): SafeMediaCandidate | undefined {
  const apiCandidate = readBestSafeMediaCandidate(media.video_versions, {
    requireDimensions: options.requireDimensions === true,
    urlFields: ["url"],
    widthFields: ["width"],
    heightFields: ["height"],
  });
  if (apiCandidate !== undefined) {
    return apiCandidate;
  }

  if (options.videoFallbacks?.videoUrl !== true) {
    return undefined;
  }

  const videoUrl = readSafeMediaString(media, "video_url");
  return videoUrl === undefined || options.requireDimensions === true
    ? undefined
    : { url: videoUrl };
}

function readFirstSafeMediaString(
  record: Record<string, unknown>,
  fields: readonly string[],
): string | undefined {
  for (const field of fields) {
    const value = readSafeMediaString(record, field);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

function readFirstSafeMediaPositiveNumber(
  record: Record<string, unknown>,
  fields: readonly string[],
): number | undefined {
  for (const field of fields) {
    const value = readSafeMediaPositiveNumber(record, field);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

function mediaArea(
  width: number | undefined,
  height: number | undefined,
): number {
  return (width ?? 0) * (height ?? 0);
}
