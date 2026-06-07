import type { ProfileBioSetOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import { updateProfileBio } from "../lib/profileEdit.js";

export async function runProfileBioSet(
  options: ProfileBioSetOptions,
  ctx: CliContext,
): Promise<void> {
  if (options.yes !== true) {
    throw new Error("Profile bio update requires --yes.");
  }

  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);

  await updateProfileBio({
    text: options.text,
    cookieHeader: cookies.header,
    tokens,
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log("Instagram profile bio updated successfully.");
}
