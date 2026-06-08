import { runBlockedList, runBlockedMutation } from "../commands/blocked.js";
import { runComments } from "../commands/comments.js";
import { runLikers } from "../commands/likers.js";
import { runNoteGet, runNoteSet } from "../commands/note.js";
import { runPost } from "../commands/post.js";
import { runProfileBioSet } from "../commands/profile.js";
import { runRelationships } from "../commands/relationships.js";
import { runReplies } from "../commands/replies.js";
import { runSetup } from "../commands/setup.js";
import { runTimeline } from "../commands/timeline.js";
import { runWhoami } from "../commands/whoami.js";
import { helpGuidance } from "./commandCatalog.js";
import { helpText } from "./help.js";
import { parseCliArgs } from "./options.js";
import { createCliContext } from "./shared.js";

export async function run(
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
): Promise<number> {
  try {
    const command = parseCliArgs(argv);
    const ctx = createCliContext(env);

    if (command.kind === "help") {
      console.log(helpText(command.topic));
      return 0;
    }

    if (command.kind === "whoami") {
      await runWhoami(command.options, ctx);
      return 0;
    }

    if (command.kind === "setup") {
      await runSetup(command.options, ctx);
      return 0;
    }

    if (command.kind === "following" || command.kind === "followers") {
      await runRelationships(command.kind, command.options, ctx);
      return 0;
    }

    if (command.kind === "likers") {
      await runLikers(command.options, ctx);
      return 0;
    }

    if (command.kind === "timeline") {
      await runTimeline(command.options, ctx);
      return 0;
    }

    if (command.kind === "post") {
      await runPost(command.options, ctx);
      return 0;
    }

    if (command.kind === "comments") {
      await runComments(command.options, ctx);
      return 0;
    }

    if (command.kind === "replies") {
      await runReplies(command.options, ctx);
      return 0;
    }

    if (command.kind === "profile-bio-set") {
      await runProfileBioSet(command.options, ctx);
      return 0;
    }

    if (command.kind === "blocked-list") {
      await runBlockedList(command.options, ctx);
      return 0;
    }

    if (
      command.kind === "blocked-block" ||
      command.kind === "blocked-unblock"
    ) {
      await runBlockedMutation(
        command.kind === "blocked-block" ? "block" : "unblock",
        command.options,
        ctx,
      );
      return 0;
    }

    if (command.kind === "note-get") {
      await runNoteGet(command.options, ctx);
      return 0;
    }

    if (command.kind === "note-set") {
      await runNoteSet(command.options, ctx);
      return 0;
    }

    throw new Error("Unsupported command.");
  } catch (error) {
    console.error(formatCliError(error, argv));
    return 1;
  }
}

export { helpText };

function formatCliError(error: unknown, argv: string[]): string {
  return [
    `Error: ${errorMessage(error)}`,
    `Help: ${helpGuidance(argv[0])}`,
  ].join("\n");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error.";
}
