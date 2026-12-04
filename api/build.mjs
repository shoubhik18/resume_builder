import * as esbuild from "esbuild";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(fileURLToPath(import.meta.url));

function printProblems(title, problems) {
  for (const problem of problems) {
    const location = problem.location
      ? `${problem.location.file}:${problem.location.line}:${problem.location.column}`
      : "";
    console.error(`${title}: ${problem.text}${location ? `\n  ${location}` : ""}`);
  }
}

// The API must not load the job queue (BullMQ/Redis) or the scraper (Playwright);
// those run as separate processes (dist/jobs-worker.js, dist/jobs-scraper.js).
const API_FORBIDDEN_PACKAGES = /^(bullmq|ioredis|playwright|playwright-core)(\/|$)/;
const API_FORBIDDEN_SOURCES = /src[\\/]modules[\\/]jobs[\\/](queues|workers|scraper[\\/](browser|providers|services)|scripts)[\\/]/;

function apiBundleProblems(metafile) {
  const server = Object.entries(metafile.outputs).find(([file]) => file.replace(/\\/g, "/").endsWith("dist/server.js"));
  if (!server) return ["dist/server.js was not produced."];
  const [, output] = server;
  const problems = [];
  for (const entry of output.imports) {
    if (entry.external && API_FORBIDDEN_PACKAGES.test(entry.path)) {
      problems.push(`dist/server.js imports ${entry.path}`);
    }
  }
  for (const input of Object.keys(output.inputs)) {
    if (API_FORBIDDEN_SOURCES.test(input)) problems.push(`dist/server.js includes ${input}`);
  }
  return problems;
}

try {
  const result = await esbuild.build({
    entryPoints: {
      server: path.join(root, "src/server.ts"),
      "jobs-worker": path.join(root, "src/modules/jobs/scripts/job-processing.worker.ts"),
      "jobs-scraper": path.join(root, "src/modules/jobs/scripts/run-scraper.ts"),
    },
    outdir: path.join(root, "dist"),
    metafile: true,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    packages: "external",
    sourcemap: true,
    logLevel: "silent",
    plugins: [
      {
        name: "backend-path-alias",
        setup(build) {
          build.onResolve({ filter: /^@\// }, async (args) => {
            const resolved = await build.resolve(`./${args.path.slice(2)}`, {
              resolveDir: path.join(root, "src"),
              kind: args.kind,
            });
            return { path: resolved.path, errors: resolved.errors, warnings: resolved.warnings };
          });
        },
      },
    ],
  });

  if (result.errors.length > 0) {
    printProblems("Error", result.errors);
    console.error("\nBUILD FAILED");
    process.exit(1);
  }

  const forbidden = apiBundleProblems(result.metafile);
  if (forbidden.length > 0) {
    for (const problem of forbidden) console.error(`Error: ${problem} (job queue/scraper code must stay out of the API)`);
    console.error("\nBUILD FAILED");
    process.exit(1);
  }

  if (result.warnings.length > 0) {
    printProblems("Warning", result.warnings);
    console.log(`\nBUILD SUCCESSFUL with ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}`);
    process.exit(0);
  }

  console.log("\nBUILD SUCCESSFUL");
} catch (error) {
  if (error && Array.isArray(error.errors)) {
    printProblems("Error", error.errors);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  console.error("\nBUILD FAILED");
  process.exit(1);
}