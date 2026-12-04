export interface ReprocessArgs {
  filter: { parserVersion: string } | { rawJobId: string };
  limit: number | undefined;
  /** False = dry run: list what would be reprocessed, write nothing. */
  apply: boolean;
}

const VALUE_OPTIONS = ["--parser-version", "--raw-job-id", "--limit"] as const;

export function parseReprocessArgs(argv: readonly string[]): ReprocessArgs {
  const values = new Map<string, string>();
  let apply = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const [name, inline] = arg.split(/=(.*)/s, 2) as [string, string | undefined];

    if (name === "--apply") {
      apply = true;
      continue;
    }

    if (!(VALUE_OPTIONS as readonly string[]).includes(name)) {
      throw new Error(`Unknown option ${name}`);
    }

    const value = inline ?? argv[++i];

    if (!value || value.startsWith("--")) {
      throw new Error(`${name} needs a value`);
    }

    values.set(name, value);
  }

  const parserVersion = values.get("--parser-version");
  const rawJobId = values.get("--raw-job-id");

  if (parserVersion && rawJobId) {
    throw new Error("Pass --parser-version or --raw-job-id, not both");
  }

  if (!parserVersion && !rawJobId) {
    throw new Error("Pass --parser-version or --raw-job-id");
  }

  const limitText = values.get("--limit");
  const limit = limitText === undefined ? undefined : Number(limitText);

  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
    throw new Error(`--limit must be a positive whole number, got "${limitText}"`);
  }

  return {
    filter: rawJobId ? { rawJobId } : { parserVersion: parserVersion! },
    limit,
    apply,
  };
}
