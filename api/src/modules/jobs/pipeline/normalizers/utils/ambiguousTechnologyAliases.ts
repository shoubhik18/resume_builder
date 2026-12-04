/**
 * Job-side matching rules for technology aliases that collide with ordinary
 * job-posting prose. The alias data itself (shared with resumes) is unchanged;
 * these rules only make the JOB extractor stricter.
 *
 * An ambiguous alias matches only:
 *   - in its product casing ("Go", "React", "Swift") or ALL CAPS ("GO", "AI"),
 *   - with strict boundaries ("go-to-market", "R&D", "C-level" do not match),
 *   - and, for Titlecase words at the start of a sentence or bullet, only when
 *     it reads like a list item ("React, Redux" yes; "React quickly" no).
 *
 * Every alias of 1-3 letters is ambiguous automatically. The words below are
 * the longer aliases that are also common English (or names) in job postings.
 */
export const AMBIGUOUS_ALIAS_WORDS: ReadonlySet<string> = new Set([
  "adonis", "agile", "airflow", "alpine", "amplitude", "angular", "asana", "atom",
  "aurora", "babel", "backbone", "bamboo", "bash", "bootstrap", "brew", "bubble",
  "caddy", "caffe", "capacitor", "cargo", "cassandra", "chai", "chef", "chroma",
  "claude", "clerk", "composer", "confluence", "crystal", "cucumber", "dart",
  "drizzle", "echo", "eclipse", "electron", "ember", "enzyme", "envoy", "expo",
  "express", "fedora", "fiber", "flask", "foundation", "gatsby", "gemini", "ghost",
  "grunt", "gulp", "hardhat", "helm", "hibernate", "hive", "illustrator", "insomnia",
  "ionic", "jasmine", "jenkins", "jest", "julia", "lambda", "less", "lisp", "llama",
  "looker", "luigi", "make", "maven", "mercurial", "mistral", "mocha", "mongoose",
  "neptune", "nest", "next", "node", "notion", "oracle", "packer", "pandas", "parcel",
  "pascal", "passport", "perforce", "phaser", "phoenix", "pinecone", "polygon",
  "postman", "presto", "pulsar", "puppet", "pyramid", "quasar", "radix", "rails",
  "railway", "rancher", "react", "recoil", "redshift", "remix", "render", "rest",
  "restful", "retool", "rocket", "rollup", "ruby", "rust", "sanity", "sass", "scheme",
  "segment", "sentry", "shell", "sinatra", "sketch", "slack", "snowflake", "soap",
  "solidity", "spark", "spinnaker", "spring", "storm", "storybook", "stylus",
  "superset", "svelte", "swagger", "swift", "tableau", "tailwind", "tomcat",
  "tornado", "transformers", "truffle", "unity", "unreal", "vagrant", "varnish",
  "waterfall", "windows", "yarn",
]);

/**
 * Aliases that never identify a technology on their own in a job posting.
 *   cv  - "send your CV" (resume), not Computer Vision
 *   ts  - "TS/SCI clearance", not TypeScript
 *   apt - "APT" (advanced persistent threat) in security roles
 *   rtl - "RTL design" (register-transfer level) in silicon roles
 */
export const DISABLED_JOB_ALIASES: ReadonlySet<string> = new Set([
  "cv",
  "ts",
  "apt",
  "rtl",
]);
