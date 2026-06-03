import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCookieHeaderNames } from "./manual.js";
import type { CookieRecord, ResolvedCookies } from "./types.js";

const currentDir = dirname(fileURLToPath(import.meta.url));
const instagramCookieUrl = new URL("https://www.instagram.com/");

type IndexedCookieRecord = {
  record: CookieRecord;
  index: number;
};

export function defaultDiaBridgePath(): string {
  return resolve(
    currentDir,
    "../../../swift/DiaCookieBridge/.build/release/DiaCookieBridge",
  );
}

function isCookieRecord(value: unknown): value is CookieRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.domain === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.value === "string"
  );
}

export function parseDiaBridgeOutput(output: string): CookieRecord[] {
  const parsed: unknown = JSON.parse(output);
  if (!Array.isArray(parsed) || !parsed.every(isCookieRecord)) {
    throw new Error("Dia bridge returned invalid cookie JSON.");
  }
  return parsed;
}

export function cookieRecordsToHeader(records: CookieRecord[]): string {
  return normalizeCookieRecordsForInstagram(records)
    .map((record) => `${record.name}=${record.value}`)
    .join("; ");
}

function normalizeCookieRecordsForInstagram(
  records: CookieRecord[],
): CookieRecord[] {
  const selectedRecords = new Map<string, IndexedCookieRecord>();

  for (const [index, record] of records.entries()) {
    if (
      record.name.length === 0 ||
      record.value.length === 0 ||
      !isRecordApplicableToInstagram(record)
    ) {
      continue;
    }

    const selected = selectedRecords.get(record.name);
    const candidate = { record, index };
    if (
      selected === undefined ||
      compareCookieRecordPriority(candidate, selected) > 0
    ) {
      selectedRecords.set(record.name, candidate);
    }
  }

  return [...selectedRecords.values()].map(({ record }) => record);
}

function isRecordApplicableToInstagram(record: CookieRecord): boolean {
  return (
    domainMatchesHost(record.domain, instagramCookieUrl.hostname) &&
    pathMatchesRequest(record.path, instagramCookieUrl.pathname) &&
    !isExpired(record)
  );
}

function domainMatchesHost(domain: string, host: string): boolean {
  const normalizedDomain = normalizeCookieDomain(domain);
  return normalizedDomain === host || host.endsWith(`.${normalizedDomain}`);
}

function normalizeCookieDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^\.+/, "");
}

function pathMatchesRequest(
  path: string | undefined,
  requestPath: string,
): boolean {
  const cookiePath = normalizeCookiePath(path);
  if (requestPath === cookiePath) {
    return true;
  }
  if (!requestPath.startsWith(cookiePath)) {
    return false;
  }
  return (
    cookiePath.endsWith("/") || requestPath.charAt(cookiePath.length) === "/"
  );
}

function normalizeCookiePath(path: string | undefined): string {
  if (path === undefined || path.length === 0) {
    return "/";
  }
  return path.startsWith("/") ? path : `/${path}`;
}

function isExpired(record: CookieRecord): boolean {
  return (
    record.expires !== undefined &&
    record.expires !== null &&
    record.expires <= Date.now() / 1000
  );
}

function compareCookieRecordPriority(
  candidate: IndexedCookieRecord,
  selected: IndexedCookieRecord,
): number {
  return (
    cookieDomainSpecificity(candidate.record) -
      cookieDomainSpecificity(selected.record) ||
    cookiePathSpecificity(candidate.record) -
      cookiePathSpecificity(selected.record) ||
    cookieExpiryPriority(candidate.record) -
      cookieExpiryPriority(selected.record) ||
    candidate.index - selected.index
  );
}

function cookieDomainSpecificity(record: CookieRecord): number {
  return normalizeCookieDomain(record.domain).length;
}

function cookiePathSpecificity(record: CookieRecord): number {
  return normalizeCookiePath(record.path).length;
}

function cookieExpiryPriority(record: CookieRecord): number {
  return record.expires ?? Number.POSITIVE_INFINITY;
}

export async function resolveDiaCookieHeader(
  profile?: string,
  bridgePath?: string,
): Promise<ResolvedCookies> {
  const executable = bridgePath ?? defaultDiaBridgePath();
  const args = ["--domain", "instagram.com"];
  if (profile !== undefined) {
    args.push("--profile", profile);
  }

  const output = await runBridge(executable, args);
  const header = cookieRecordsToHeader(parseDiaBridgeOutput(output)).trim();
  if (header.length === 0) {
    throw new Error("No instagram.com cookies found through the Dia bridge.");
  }

  return {
    header,
    names: parseCookieHeaderNames(header),
    source: {
      kind: "dia",
      ...(profile === undefined ? {} : { profile }),
      ...(bridgePath === undefined ? {} : { bridgePath }),
    },
  };
}

async function runBridge(executable: string, args: string[]): Promise<string> {
  return new Promise((resolveOutput, reject) => {
    const child = spawn(executable, args, {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    child.on("error", (error) => reject(error));
    child.on("close", (code) => {
      if (code === 0) {
        resolveOutput(Buffer.concat(stdoutChunks).toString("utf8"));
        return;
      }
      const diagnostic = Buffer.concat(stderrChunks).toString("utf8").trim();
      reject(
        new Error(
          `Dia bridge failed with exit code ${code}${diagnostic.length > 0 ? `: ${diagnostic}` : ""}`,
        ),
      );
    });
  });
}
