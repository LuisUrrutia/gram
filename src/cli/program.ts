import { runBlockedList, runBlockedMutation } from "../commands/blocked.js";
import { runComments } from "../commands/comments.js";
import { runLikers } from "../commands/likers.js";
import { runNoteSet } from "../commands/note.js";
import { runPost } from "../commands/post.js";
import { runProfileBioSet } from "../commands/profile.js";
import { runRelationships } from "../commands/relationships.js";
import { runReplies } from "../commands/replies.js";
import { runSetup } from "../commands/setup.js";
import { runTimeline } from "../commands/timeline.js";
import { runWhoami } from "../commands/whoami.js";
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

    await runNoteSet(command.options, ctx);
    return 0;
  } catch (error) {
    console.error(formatCliError(error, argv));
    return 1;
  }
}

export { helpText };

function formatCliError(error: unknown, argv: string[]): string {
  return [`Error: ${errorMessage(error)}`, `Help: ${helpGuidance(argv)}`].join(
    "\n",
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error.";
}

function helpGuidance(argv: string[]): string {
  const command = argv[0];
  if (command === "note") {
    return "Run `gram help note` for note usage, cookie options, execution behavior, and dry-run guidance.";
  }
  if (command === "whoami") {
    return "Run `gram help whoami` for whoami usage and cookie requirements.";
  }
  if (command === "setup") {
    return "Run `gram help setup` for setup usage and browser-source options.";
  }
  if (command === "following" || command === "followers") {
    return `Run \`gram help ${command}\` for ${command} usage, cookie requirements, and limit options.`;
  }
  if (command === "likers") {
    return "Run `gram help likers` for likers usage, cookie requirements, and post URL or shortcode requirements.";
  }
  if (command === "timeline") {
    return "Run `gram help timeline` for timeline usage, cookie requirements, pagination, and safety notes.";
  }
  if (command === "post") {
    return "Run `gram help post` for post usage, cookie requirements, and safety notes.";
  }
  if (command === "comments") {
    return "Run `gram help comments` for comments usage, cookie requirements, pagination, and safety notes.";
  }
  if (command === "replies") {
    return "Run `gram help replies` for replies usage, cookie requirements, pagination, and safety notes.";
  }
  if (command === "profile") {
    return "Run `gram help profile` for profile bio usage, cookie requirements, and confirmation guidance.";
  }
  if (command === "blocked") {
    return "Run `gram help blocked` for list usage, block/unblock usage, and target requirements.";
  }
  return "Run `gram help` for available commands.";
}
