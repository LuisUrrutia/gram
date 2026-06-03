import {
  DEFAULT_IG_APP_ID,
  DEFAULT_USER_AGENT,
  INSTAGRAM_PROFILE_EDIT_FORM_DATA_ENDPOINT,
  INSTAGRAM_WEB_ACCOUNT_EDIT_ENDPOINT,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const PROFILE_EDIT_REFERER = "https://www.instagram.com/accounts/edit/";

export type UpdateProfileBioInput = {
  text: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export async function updateProfileBio(
  input: UpdateProfileBioInput,
): Promise<void> {
  validateProfileBioInput(input);

  const fetchImpl = input.fetchImpl ?? fetch;
  const headers = buildProfileEditHeaders(input);
  const formDataResponse = await fetchImpl(
    INSTAGRAM_PROFILE_EDIT_FORM_DATA_ENDPOINT,
    {
      method: "GET",
      headers,
    },
  );

  if (!formDataResponse.ok) {
    throw new Error(
      `Instagram profile edit form GET failed with HTTP ${formDataResponse.status}.`,
    );
  }

  const currentFields = parseEditableFormData(await formDataResponse.json());
  currentFields.set("biography", input.text);

  const updateResponse = await fetchImpl(INSTAGRAM_WEB_ACCOUNT_EDIT_ENDPOINT, {
    method: "POST",
    headers: {
      ...headers,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: currentFields,
  });

  if (!updateResponse.ok) {
    throw new Error(
      `Instagram profile bio POST failed with HTTP ${updateResponse.status}.`,
    );
  }
}

function validateProfileBioInput(input: UpdateProfileBioInput): void {
  if (input.text.trim().length === 0) {
    throw new Error("Profile bio text cannot be empty.");
  }
  if (input.cookieHeader.trim().length === 0) {
    throw new Error("Profile bio update requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error(
      "Profile bio update requires cookies containing sessionid.",
    );
  }
  if (
    input.tokens.csrftoken === undefined ||
    input.tokens.csrftoken.length === 0
  ) {
    throw new Error(
      "Profile bio update requires cookies containing csrftoken.",
    );
  }
}

function buildProfileEditHeaders(
  input: UpdateProfileBioInput,
): Record<string, string> {
  return {
    cookie: input.cookieHeader,
    "x-csrftoken": input.tokens.csrftoken ?? "",
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    referer: PROFILE_EDIT_REFERER,
    origin: "https://www.instagram.com",
    "user-agent": input.userAgent ?? DEFAULT_USER_AGENT,
  };
}

function parseEditableFormData(body: unknown): URLSearchParams {
  if (!isRecord(body) || !isRecord(body.form_data)) {
    throw new Error(
      "Instagram profile edit form response did not include form_data.",
    );
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body.form_data)) {
    if (typeof value === "string") {
      params.set(key, value);
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      params.set(key, String(value));
    }
    if (typeof value === "boolean") {
      params.set(key, value ? "true" : "false");
    }
  }
  return params;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
