type CommandShape = {
  key: string;
  text: string;
};

type CommandCatalogEntry = {
  helpTopic: string;
  rootOrder: number;
  rootUsageRows: readonly string[];
  rootCommandRows: readonly string[];
  rootShapeFragments: readonly string[];
  shapes: readonly CommandShape[];
  helpGuidance: string;
};

const COMMAND_CATALOG = [
  {
    helpTopic: "note",
    rootOrder: 1,
    rootUsageRows: ["gram note [options]", "gram note set <text> [options]"],
    rootCommandRows: [
      "note               Show the current Instagram Note",
      "note set <text>    Prepare or send an Instagram Note update",
    ],
    rootShapeFragments: ["gram note", "gram note set <text>"],
    shapes: [
      {
        key: "note",
        text: "gram note [options] or gram note set <text> [options].",
      },
    ],
    helpGuidance:
      "Run `gram help note` for note usage, cookie options, read-only output, execution behavior, and dry-run guidance.",
  },
  {
    helpTopic: "whoami",
    rootOrder: 2,
    rootUsageRows: ["gram whoami [options]"],
    rootCommandRows: [
      "whoami             Show the logged-in Instagram account",
    ],
    rootShapeFragments: ["gram whoami"],
    shapes: [{ key: "whoami", text: "gram whoami [options]." }],
    helpGuidance:
      "Run `gram help whoami` for whoami usage and cookie requirements.",
  },
  {
    helpTopic: "setup",
    rootOrder: 14,
    rootUsageRows: ["gram setup [options]"],
    rootCommandRows: [
      "setup              Detect and save the active Instagram cookie source",
    ],
    rootShapeFragments: ["gram setup"],
    shapes: [{ key: "setup", text: "gram setup [options]." }],
    helpGuidance:
      "Run `gram help setup` for setup usage and browser-source options.",
  },
  {
    helpTopic: "following",
    rootOrder: 3,
    rootUsageRows: ["gram following [options]"],
    rootCommandRows: [
      "following          List accounts the target user follows",
    ],
    rootShapeFragments: ["gram following"],
    shapes: [{ key: "following", text: "gram following [options]." }],
    helpGuidance:
      "Run `gram help following` for following usage, cookie requirements, and limit options.",
  },
  {
    helpTopic: "followers",
    rootOrder: 4,
    rootUsageRows: ["gram followers [options]"],
    rootCommandRows: [
      "followers          List accounts following the target user",
    ],
    rootShapeFragments: ["gram followers"],
    shapes: [{ key: "followers", text: "gram followers [options]." }],
    helpGuidance:
      "Run `gram help followers` for followers usage, cookie requirements, and limit options.",
  },
  {
    helpTopic: "likers",
    rootOrder: 5,
    rootUsageRows: ["gram likers <post-url-or-shortcode> [options]"],
    rootCommandRows: [
      "likers             List accounts that liked one media item",
    ],
    rootShapeFragments: ["gram likers <post-url-or-shortcode>"],
    shapes: [
      {
        key: "likers",
        text: "gram likers <post-url-or-shortcode> [options].",
      },
    ],
    helpGuidance:
      "Run `gram help likers` for likers usage, cookie requirements, and post URL or shortcode requirements.",
  },
  {
    helpTopic: "timeline",
    rootOrder: 6,
    rootUsageRows: ["gram timeline [options]"],
    rootCommandRows: [
      "timeline           List safe fields from the logged-in home timeline",
    ],
    rootShapeFragments: ["gram timeline"],
    shapes: [{ key: "timeline", text: "gram timeline [options]." }],
    helpGuidance:
      "Run `gram help timeline` for timeline usage, cookie requirements, pagination, and safety notes.",
  },
  {
    helpTopic: "post",
    rootOrder: 7,
    rootUsageRows: ["gram post <shortcode-or-url> [options]"],
    rootCommandRows: [
      "post               Show safe details for one Instagram post or reel",
    ],
    rootShapeFragments: ["gram post <shortcode-or-url>"],
    shapes: [{ key: "post", text: "gram post <shortcode-or-url> [options]." }],
    helpGuidance:
      "Run `gram help post` for post usage, cookie requirements, and safety notes.",
  },
  {
    helpTopic: "comments",
    rootOrder: 8,
    rootUsageRows: ["gram comments <media-id|post-url|shortcode> [options]"],
    rootCommandRows: [
      "comments           List safe fields from a media comments page",
    ],
    rootShapeFragments: [
      "gram comments <media-id|post-url|shortcode> [options]",
    ],
    shapes: [
      {
        key: "comments",
        text: "gram comments <media-id|post-url|shortcode> [options].",
      },
    ],
    helpGuidance:
      "Run `gram help comments` for comments usage, cookie requirements, pagination, and safety notes.",
  },
  {
    helpTopic: "replies",
    rootOrder: 9,
    rootUsageRows: [
      "gram replies <media-id|post-url|shortcode> <comment-id> [options]",
    ],
    rootCommandRows: [
      "replies            List safe fields from a comment replies page",
    ],
    rootShapeFragments: [
      "gram replies <media-id|post-url|shortcode> <comment-id> [options]",
    ],
    shapes: [
      {
        key: "replies",
        text: "gram replies <media-id|post-url|shortcode> <comment-id> [options].",
      },
    ],
    helpGuidance:
      "Run `gram help replies` for replies usage, cookie requirements, pagination, and safety notes.",
  },
  {
    helpTopic: "profile",
    rootOrder: 10,
    rootUsageRows: ["gram profile bio set <text> --yes [options]"],
    rootCommandRows: [
      "profile bio set    Update the logged-in profile biography",
    ],
    rootShapeFragments: ["gram profile bio set <text> --yes"],
    shapes: [
      {
        key: "profileBioSet",
        text: "gram profile bio set <text> --yes.",
      },
    ],
    helpGuidance:
      "Run `gram help profile` for profile bio usage, cookie requirements, and confirmation guidance.",
  },
  {
    helpTopic: "blocked",
    rootOrder: 11,
    rootUsageRows: [
      "gram blocked list [options]",
      "gram blocked block <id|handle> --yes [options]",
      "gram blocked unblock <id|handle> --yes [options]",
    ],
    rootCommandRows: [
      "blocked list       List blocked accounts for the logged-in user",
      "blocked block      Block an Instagram user id or handle",
      "blocked unblock    Unblock an Instagram user id or handle",
    ],
    rootShapeFragments: [
      "gram blocked list",
      "gram blocked block <id|handle> --yes",
      "gram blocked unblock <id|handle> --yes",
    ],
    shapes: [
      { key: "blockedList", text: "gram blocked list [options]." },
      {
        key: "blocked",
        text: "gram blocked list, gram blocked block <id|handle> --yes, or gram blocked unblock <id|handle> --yes.",
      },
    ],
    helpGuidance:
      "Run `gram help blocked` for list usage, block/unblock usage, and target requirements.",
  },
] as const satisfies readonly CommandCatalogEntry[];

const HELP_COMMAND_FACT = {
  command: "help",
  rootUsageRow: "gram help [command]",
  rootCommandRow: "help [command]     Show root or command-specific help",
  shape: { key: "help", text: "gram help [command]." },
} as const;

export type HelpTopic = (typeof COMMAND_CATALOG)[number]["helpTopic"];

export type RootCommand = HelpTopic | typeof HELP_COMMAND_FACT.command;

export type RelationshipRootCommand = Extract<
  HelpTopic,
  "following" | "followers"
>;

export type RootCommandDefinition =
  | { command: typeof HELP_COMMAND_FACT.command; helpTopic: undefined }
  | { command: HelpTopic; helpTopic: HelpTopic };

export type ExpectedCommandShapeKey =
  | "root"
  | typeof HELP_COMMAND_FACT.shape.key
  | (typeof COMMAND_CATALOG)[number]["shapes"][number]["key"];

type CatalogCommandShape = (typeof COMMAND_CATALOG)[number]["shapes"][number];

export const SUPPORTED_HELP_TOPICS = COMMAND_CATALOG.map(
  (entry) => entry.helpTopic,
);

export const ROOT_USAGE_ROWS = [
  ...rootOrderedCommandCatalog().flatMap((entry) => entry.rootUsageRows),
  HELP_COMMAND_FACT.rootUsageRow,
];

export const ROOT_COMMAND_ROWS = [
  ...rootOrderedCommandCatalog().flatMap((entry) => entry.rootCommandRows),
  HELP_COMMAND_FACT.rootCommandRow,
];

const EXPECTED_COMMAND_SHAPES = [
  {
    key: "root",
    text: `${sentenceList(
      rootOrderedCommandCatalog().flatMap((entry) => entry.rootShapeFragments),
    )}.`,
  },
  HELP_COMMAND_FACT.shape,
  ...commandShapes(),
] satisfies readonly { key: ExpectedCommandShapeKey; text: string }[];

export function isHelpTopic(topic: string): topic is HelpTopic {
  return SUPPORTED_HELP_TOPICS.includes(topic as HelpTopic);
}

export function isRelationshipRootCommand(
  command: RootCommand,
): command is RelationshipRootCommand {
  return command === "following" || command === "followers";
}

export function resolveRootCommand(
  command: string | undefined,
): RootCommandDefinition | undefined {
  if (command === HELP_COMMAND_FACT.command) {
    return { command, helpTopic: undefined };
  }

  const helpTopic = helpTopicForRootCommand(command);
  return helpTopic === undefined
    ? undefined
    : { command: helpTopic, helpTopic };
}

export function helpTopicForRootCommand(
  command: string | undefined,
): HelpTopic | undefined {
  return COMMAND_CATALOG.find((entry) => entry.helpTopic === command)
    ?.helpTopic;
}

export function expectedCommandShape(shape: ExpectedCommandShapeKey): string {
  return `Expected command shape: ${commandShapeText(shape)}`;
}

export function helpGuidance(command: string | undefined): string {
  const guidance = COMMAND_CATALOG.find(
    (entry) => entry.helpTopic === command,
  )?.helpGuidance;
  return guidance ?? "Run `gram help` for available commands.";
}

function commandShapeText(shape: ExpectedCommandShapeKey): string {
  const commandShape = EXPECTED_COMMAND_SHAPES.find(
    (candidate) => candidate.key === shape,
  );
  if (commandShape !== undefined) {
    return commandShape.text;
  }
  throw new Error(`Unknown command shape: ${shape}`);
}

function commandShapes(): readonly CatalogCommandShape[] {
  const shapes: CatalogCommandShape[] = [];
  for (const entry of COMMAND_CATALOG) {
    shapes.push(...entry.shapes);
  }
  return shapes;
}

function rootOrderedCommandCatalog(): readonly (typeof COMMAND_CATALOG)[number][] {
  return [...COMMAND_CATALOG].sort(
    (left, right) => left.rootOrder - right.rootOrder,
  );
}

function sentenceList(items: readonly string[]): string {
  if (items.length === 0) {
    return "";
  }
  if (items.length === 1) {
    return items[0] ?? "";
  }

  const last = items[items.length - 1];
  const head = items.slice(0, -1).join(", ");
  return `${head}, or ${last}`;
}
