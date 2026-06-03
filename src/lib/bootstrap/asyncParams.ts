export type BootstrapAsyncParamsDocument = {
  moduleDefinitions: BootstrapModuleDefinition[];
  bootloaderPayloads: BootstrapBootloaderPayload[];
};

export type BootstrapAsyncParams = {
  __dyn: string;
  __csr: string;
  __hsdp: string;
  __hblp: string;
  __sjsp: string;
};

export type BootstrapModuleDefinition = {
  source: BootstrapModuleDefinitionSource;
  moduleName: string;
  moduleIndex?: number;
};

export type BootstrapModuleDefinitionSource =
  | "ScheduledServerJS"
  | "__bbox.define";

export type BootstrapBootloaderPayload = {
  source: "Bootloader.handlePayload";
  resources: BootstrapBootloaderResource[];
  indexUpgrades: BootstrapBootloaderIndexUpgrades;
};

export type BootstrapBootloaderResource = {
  id?: string;
  type?: string;
  c: boolean;
  p: number[];
};

export type BootstrapBootloaderIndexUpgrades = Partial<
  Record<BootstrapBootloaderIndexUpgradeKey, number[]>
>;

export type BootstrapBootloaderIndexUpgradeKey = "__hsdp" | "__hblp" | "__sjsp";

type BootstrapSourceHint =
  | BootstrapModuleDefinitionSource
  | BootstrapBootloaderPayload["source"];

const BITMAP_ALPHABET =
  "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
const DATA_SJS_SCRIPT_PATTERN =
  /<script\b[^>]*\bdata-sjs\b[^>]*>([\s\S]*?)<\/script>/gi;
const INDEX_UPGRADE_KEYS = ["__hsdp", "__hblp", "__sjsp"] as const;

export function compressBitmap(indices: Iterable<number>): string {
  const sortedIndexes = [
    ...new Set([...indices].filter(isNonNegativeInteger)),
  ].sort((left, right) => left - right);
  const lastIndex = sortedIndexes.at(-1);
  if (lastIndex === undefined) {
    return "";
  }

  const indexSet = new Set(sortedIndexes);
  let currentBit = indexSet.has(0) ? 1 : 0;
  let runLength = 1;
  const encodedRuns: string[] = [];

  for (let index = 1; index <= lastIndex; index += 1) {
    const bit = indexSet.has(index) ? 1 : 0;
    if (bit === currentBit) {
      runLength += 1;
      continue;
    }

    encodedRuns.push(encodeBitmapRun(runLength));
    currentBit = bit;
    runLength = 1;
  }

  encodedRuns.push(encodeBitmapRun(runLength));
  return encodeBitmapBits(`${indexSet.has(0) ? 1 : 0}${encodedRuns.join("")}`);
}

export function parseResourceIndexes(value: unknown): number[] {
  const indexes: number[] = [];
  collectResourceIndexes(value, indexes);
  return dedupeNumbers(indexes);
}

export function parseBootstrapAsyncParams(
  html: string,
): BootstrapAsyncParamsDocument {
  const document: BootstrapAsyncParamsDocument = {
    moduleDefinitions: [],
    bootloaderPayloads: [],
  };

  for (const scriptText of extractDataSjsScripts(html)) {
    const parsed = JSON.parse(scriptText) as unknown;
    collectBootstrapNodes(parsed, undefined, document);
  }

  return {
    moduleDefinitions: dedupeEntries(document.moduleDefinitions),
    bootloaderPayloads: dedupeEntries(document.bootloaderPayloads),
  };
}

export function buildBootstrapAsyncParams(
  document: BootstrapAsyncParamsDocument,
): BootstrapAsyncParams {
  const dynIndexes: number[] = [];
  const csrIndexes: number[] = [];
  const upgradeIndexes: Record<BootstrapBootloaderIndexUpgradeKey, number[]> = {
    __hsdp: [],
    __hblp: [],
    __sjsp: [],
  };

  for (const definition of document.moduleDefinitions) {
    if (
      definition.moduleIndex !== undefined &&
      isNonNegativeInteger(definition.moduleIndex)
    ) {
      dynIndexes.push(definition.moduleIndex);
    }
  }

  for (const payload of document.bootloaderPayloads) {
    for (const resource of payload.resources) {
      if (resource.c) {
        csrIndexes.push(...resource.p);
      }
    }

    for (const key of INDEX_UPGRADE_KEYS) {
      const indexes = payload.indexUpgrades[key];
      if (indexes !== undefined) {
        upgradeIndexes[key].push(...indexes);
      }
    }
  }

  return {
    __dyn: compressBitmap(dynIndexes),
    __csr: compressBitmap(csrIndexes),
    __hsdp: compressBitmap(upgradeIndexes.__hsdp),
    __hblp: compressBitmap(upgradeIndexes.__hblp),
    __sjsp: compressBitmap(upgradeIndexes.__sjsp),
  };
}

function encodeBitmapRun(runLength: number): string {
  const binary = runLength.toString(2);
  return `${"0".repeat(binary.length - 1)}${binary}`;
}

function encodeBitmapBits(bits: string): string {
  const chunks = `${bits}00000`.match(/[01]{6}/g);
  if (chunks === null) {
    return "";
  }

  return chunks
    .map((chunk) => {
      const symbol = BITMAP_ALPHABET[Number.parseInt(chunk, 2)];
      if (symbol === undefined) {
        throw new Error("Invalid bitmap chunk.");
      }
      return symbol;
    })
    .join("");
}

function extractDataSjsScripts(html: string): string[] {
  const scripts: string[] = [];
  DATA_SJS_SCRIPT_PATTERN.lastIndex = 0;

  for (const match of html.matchAll(DATA_SJS_SCRIPT_PATTERN)) {
    const scriptText = match[1]?.trim();
    if (scriptText !== undefined && scriptText.length > 0) {
      scripts.push(scriptText);
    }
  }

  return scripts;
}

function collectBootstrapNodes(
  value: unknown,
  sourceHint: BootstrapSourceHint | undefined,
  document: BootstrapAsyncParamsDocument,
): void {
  if (isModuleDefinitionSource(sourceHint)) {
    const moduleDefinition = normalizeModuleDefinition(value, sourceHint);
    if (moduleDefinition !== undefined) {
      document.moduleDefinitions.push(moduleDefinition);
    }
  }

  if (isRecord(value)) {
    const bootloaderPayload = normalizeBootloaderPayload(value, sourceHint);
    if (bootloaderPayload !== undefined) {
      document.bootloaderPayloads.push(bootloaderPayload);
    }
  }

  if (Array.isArray(value)) {
    const nextSourceHint = sourceHintFromArray(value) ?? sourceHint;
    for (const item of value) {
      collectBootstrapNodes(item, nextSourceHint, document);
    }
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    collectBootstrapNodes(
      child,
      sourceHintFromProperty(key, sourceHint),
      document,
    );
  }
}

function normalizeModuleDefinition(
  value: unknown,
  source: BootstrapModuleDefinitionSource,
): BootstrapModuleDefinition | undefined {
  if (Array.isArray(value)) {
    if (!Array.isArray(value[1])) {
      return undefined;
    }

    const moduleName = value[0];
    if (typeof moduleName !== "string" || moduleName.length === 0) {
      return undefined;
    }

    const moduleIndex = normalizeInteger(value[3]);
    return {
      source,
      moduleName,
      ...(moduleIndex === undefined ? {} : { moduleIndex }),
    };
  }

  if (!isRecord(value)) {
    return undefined;
  }

  const moduleName = firstString(value, ["moduleName", "name", "module"]);
  if (moduleName === undefined) {
    return undefined;
  }

  const moduleIndex = firstInteger(value, ["moduleIndex", "index"]);
  return {
    source,
    moduleName,
    ...(moduleIndex === undefined ? {} : { moduleIndex }),
  };
}

function normalizeBootloaderPayload(
  value: Record<string, unknown>,
  sourceHint: BootstrapSourceHint | undefined,
): BootstrapBootloaderPayload | undefined {
  if (
    sourceHint !== "Bootloader.handlePayload" &&
    !hasBootloaderPayloadShape(value)
  ) {
    return undefined;
  }

  const resources = [
    ...normalizeRsrcMap(value.rsrcMap),
    ...normalizeBootloaderResources(value.resources),
  ];
  const indexUpgrades = normalizeIndexUpgrades(value.indexUpgrades);

  if (resources.length === 0 && !hasIndexUpgrades(indexUpgrades)) {
    return undefined;
  }

  return {
    source: "Bootloader.handlePayload",
    resources,
    indexUpgrades,
  };
}

function normalizeRsrcMap(value: unknown): BootstrapBootloaderResource[] {
  if (!isRecord(value)) {
    return [];
  }

  const resources: BootstrapBootloaderResource[] = [];
  for (const [id, resource] of Object.entries(value)) {
    if (!isRecord(resource)) {
      continue;
    }

    resources.push(normalizeBootloaderResource(resource, id));
  }

  return resources;
}

function normalizeBootloaderResources(
  value: unknown,
): BootstrapBootloaderResource[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const resources: BootstrapBootloaderResource[] = [];
  for (const resource of value) {
    if (!isRecord(resource)) {
      continue;
    }

    resources.push(normalizeBootloaderResource(resource));
  }

  return resources;
}

function normalizeBootloaderResource(
  value: Record<string, unknown>,
  id?: string,
): BootstrapBootloaderResource {
  const resourceId = id ?? firstString(value, ["id", "resourceId"]);
  const type = firstString(value, ["type"]);

  return {
    ...(resourceId === undefined ? {} : { id: resourceId }),
    ...(type === undefined ? {} : { type }),
    c: Boolean(value.c),
    p: parseResourceIndexes(value.p),
  };
}

function normalizeIndexUpgrades(
  value: unknown,
): BootstrapBootloaderIndexUpgrades {
  const indexUpgrades: BootstrapBootloaderIndexUpgrades = {};
  if (!isRecord(value)) {
    return indexUpgrades;
  }

  for (const key of INDEX_UPGRADE_KEYS) {
    const indexes = parseResourceIndexes(value[key]);
    if (indexes.length > 0) {
      indexUpgrades[key] = indexes;
    }
  }

  return indexUpgrades;
}

function collectResourceIndexes(value: unknown, indexes: number[]): void {
  const index = normalizeInteger(value);
  if (index !== undefined && index >= 0) {
    indexes.push(index);
    return;
  }

  if (typeof value === "string") {
    for (const part of value.split(/[:,]/)) {
      const parsedIndex = normalizeInteger(part.trim());
      if (parsedIndex !== undefined && parsedIndex >= 0) {
        indexes.push(parsedIndex);
      }
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectResourceIndexes(item, indexes);
    }
  }
}

function sourceHintFromArray(
  value: unknown[],
): BootstrapSourceHint | undefined {
  const marker = value[0];
  const method = value[1];

  if (marker === "ScheduledServerJS" && method === "handle") {
    return "ScheduledServerJS";
  }

  if (marker === "Bootloader" && method === "handlePayload") {
    return "Bootloader.handlePayload";
  }

  return undefined;
}

function sourceHintFromProperty(
  key: string,
  sourceHint: BootstrapSourceHint | undefined,
): BootstrapSourceHint | undefined {
  if (key === "ScheduledServerJS") {
    return "ScheduledServerJS";
  }

  if (key === "Bootloader" || key === "handlePayload") {
    return "Bootloader.handlePayload";
  }

  if (key === "__bbox") {
    return sourceHint === "ScheduledServerJS"
      ? "ScheduledServerJS"
      : "__bbox.define";
  }

  if (key === "define" && isModuleDefinitionSource(sourceHint)) {
    return sourceHint;
  }

  return sourceHint;
}

function isModuleDefinitionSource(
  value: BootstrapSourceHint | undefined,
): value is BootstrapModuleDefinitionSource {
  return value === "ScheduledServerJS" || value === "__bbox.define";
}

function hasBootloaderPayloadShape(value: Record<string, unknown>): boolean {
  return (
    Object.prototype.hasOwnProperty.call(value, "rsrcMap") ||
    Object.prototype.hasOwnProperty.call(value, "resources") ||
    Object.prototype.hasOwnProperty.call(value, "indexUpgrades")
  );
}

function hasIndexUpgrades(value: BootstrapBootloaderIndexUpgrades): boolean {
  return INDEX_UPGRADE_KEYS.some((key) => value[key] !== undefined);
}

function dedupeEntries<T>(entries: T[]): T[] {
  const uniqueEntries = new Map<string, T>();
  for (const entry of entries) {
    uniqueEntries.set(JSON.stringify(entry), entry);
  }

  return [...uniqueEntries.values()];
}

function dedupeNumbers(indexes: number[]): number[] {
  const uniqueIndexes = new Set<number>();
  const dedupedIndexes: number[] = [];

  for (const index of indexes) {
    if (uniqueIndexes.has(index)) {
      continue;
    }

    uniqueIndexes.add(index);
    dedupedIndexes.push(index);
  }

  return dedupedIndexes;
}

function firstString(
  record: Record<string, unknown>,
  fields: string[],
): string | undefined {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }

  return undefined;
}

function firstInteger(
  record: Record<string, unknown>,
  fields: string[],
): number | undefined {
  for (const field of fields) {
    const value = normalizeInteger(record[field]);
    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
}

function normalizeInteger(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }

  if (typeof value === "string" && /^-?\d+$/.test(value)) {
    return Number(value);
  }

  return undefined;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
