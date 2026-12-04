/** A list from the API: anything but an array is empty, and null entries are skipped. */
export function listOf<T>(value: unknown): T[] {
  return Array.isArray(value) ? value.filter((item) => item != null) : [];
}

export function formatDate(value: string | number | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function initials(name?: string | null): string {
  const parts = String(name || "You")
    .trim()
    .split(/\s+/)
    .slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || "").join("") || "Y";
}

export function scoreValue(v: unknown): number | "—" {
  return v == null || Number.isNaN(Number(v)) ? "—" : Math.round(Number(v));
}

export interface ProjectLike {
  name?: string;
  title?: string;
  project?: string;
  summary?: string;
  description?: string;
  tech_stack?: unknown;
  technologies?: unknown;
  tech?: unknown;
}

export function formatProject(p: ProjectLike | string | null | undefined): string {
  if (!p) return "";
  if (typeof p === "string") return p;
  const name = p.name || p.title || p.project || "";
  const desc = p.summary || p.description || "";
  const tech = Array.isArray(p.tech_stack)
    ? p.tech_stack.join(", ")
    : Array.isArray(p.technologies)
      ? p.technologies.join(", ")
      : Array.isArray(p.tech)
        ? p.tech.join(", ")
        : "";
  return [name, desc, tech ? `Tech: ${tech}` : ""].filter(Boolean).join(" — ");
}
