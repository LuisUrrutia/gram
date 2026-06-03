const REDACTED = "[redacted]";

const SENSITIVE_HEADER_NAMES = new Set([
  "cookie",
  "x-csrftoken",
  "x-fb-lsd",
  "fb_dtsg",
  "jazoest",
  "authorization",
]);

export function redactValue(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value.length === 0 ? "" : REDACTED;
}

export function redactHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      SENSITIVE_HEADER_NAMES.has(name.toLowerCase())
        ? (redactValue(value) ?? REDACTED)
        : value,
    ]),
  );
}
