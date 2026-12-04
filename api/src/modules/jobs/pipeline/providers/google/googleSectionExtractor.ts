// src/modules/jobs/providers/google/googleSectionExtractor.ts

export interface GoogleSections {
  version: string;
  extractedAt: string;

  title: string;
  /** The company named in the posting header ("Google", "YouTube", ...). */
  company: string;
  /** Primary location first. Empty when the header has none. */
  locations: string[];
  level: string;

  minimumQualifications: string[];
  preferredQualifications: string[];

  about: string;
  responsibilities: string[];

  /** Non-fatal extraction problems, e.g. "MISSING_SECTION:about". */
  warnings: string[];
}

type SectionKey = "minimumQualifications" | "preferredQualifications" | "about" | "responsibilities";

// Section headings, each on a line of its own.
const HEADINGS: Record<SectionKey, string> = {
  minimumQualifications: "Minimum qualifications:",
  preferredQualifications: "Preferred qualifications:",
  about: "About the job",
  responsibilities: "Responsibilities",
};

const HEADING_LINES = new Set(Object.values(HEADINGS));

// Lines that begin the legal/boilerplate footer. Any of them ends a section,
// so a missing "Information collected" line cannot let a section swallow it.
const FOOTER_MARKERS: readonly RegExp[] = [
  /^Information collected and processed/,
  /is proud to be an equal opportunity/,
  /^If you have a need that requires accommodation/,
  /^To all recruitment agencies/,
  /^Equity is granted exclusively/,
  /^Google is a global company/,
];

// Material icon labels that precede header fields.
const HEADER_ICONS = new Set(["share", "corporate_fare", "place", "bar_chart", "info_outline", "Apply", "X"]);

const PREFERRED_LOCATIONS = /from the following:\s*(.+?)\.?\s*$/;

class GoogleSectionExtractor {
  readonly version = "2.0.0";

  extract(rawText: string): GoogleSections {
    const rawLines = rawText.split(/\r?\n/);
    const lines = rawLines.map((line) => line.trim()).filter(Boolean);
    const warnings: string[] = [];

    const title = lines[0] ?? "";
    const company = this.valueAfterIcon(lines, "corporate_fare");
    const level = this.valueAfterIcon(lines, "bar_chart");
    const locations = this.extractLocations(lines);

    if (!title) warnings.push("MISSING_FIELD:title");
    if (!company) warnings.push("MISSING_FIELD:company");
    if (locations.length === 0) warnings.push("MISSING_FIELD:location");
    if (!level) warnings.push("MISSING_FIELD:level");

    const section = (key: SectionKey) => {
      const body = this.sectionLines(rawLines, HEADINGS[key]);

      if (body === undefined) {
        warnings.push(`MISSING_SECTION:${key}`);
        return [];
      }

      return body;
    };

    const minimumQualifications = this.toBullets(section("minimumQualifications"));
    const preferredQualifications = this.toBullets(section("preferredQualifications"));
    const about = section("about").join("\n").replace(/\n{3,}/g, "\n\n").trim();
    const responsibilities = this.toBullets(section("responsibilities"));

    return {
      version: this.version,
      extractedAt: new Date().toISOString(),
      title,
      company,
      locations,
      level,
      minimumQualifications,
      preferredQualifications,
      about,
      responsibilities,
      warnings,
    };
  }

  /** The line right after an icon label, unless it is another icon. */
  private valueAfterIcon(lines: string[], icon: string): string {
    const index = lines.indexOf(icon);
    const value = index >= 0 ? lines[index + 1] : undefined;

    return value && !HEADER_ICONS.has(value) ? value : "";
  }

  /**
   * Header locations sit between "place" and "bar_chart", continuation lines
   * prefixed with "; ". When the header is truncated ("+5 more"), the
   * "...from the following: A; B; C." note carries the full list.
   */
  private extractLocations(lines: string[]): string[] {
    const note = lines.map((line) => line.match(PREFERRED_LOCATIONS)).find(Boolean);

    if (note?.[1]) {
      return note[1].split(";").map((part) => part.trim()).filter(Boolean);
    }

    const start = lines.indexOf("place");

    if (start < 0) return [];

    const locations: string[] = [];

    for (const line of lines.slice(start + 1)) {
      if (HEADER_ICONS.has(line)) break;

      const location = line.replace(/^;\s*/, "").trim();

      if (location && !/^\+\s*\d+\s+more$/i.test(location)) {
        locations.push(location);
      }
    }

    return locations;
  }

  /**
   * Raw lines after a heading, up to the next heading or footer line.
   * Undefined when the heading is absent.
   */
  private sectionLines(rawLines: string[], heading: string): string[] | undefined {
    const start = rawLines.findIndex((line) => line.trim() === heading);

    if (start < 0) return undefined;

    const body: string[] = [];

    for (const line of rawLines.slice(start + 1)) {
      const trimmed = line.trim();

      if (HEADING_LINES.has(trimmed) || FOOTER_MARKERS.some((marker) => marker.test(trimmed))) {
        break;
      }

      body.push(line);
    }

    return body;
  }

  /**
   * One item per bullet. A line starting lowercase after a line without
   * closing punctuation is a wrapped continuation of that bullet.
   */
  private toBullets(lines: string[]): string[] {
    const bullets: string[] = [];

    for (const raw of lines) {
      const line = raw.trim();

      if (!line) continue;

      const previous = bullets[bullets.length - 1];

      if (previous !== undefined && /^[a-z]/.test(line) && !/[.;:!?]$/.test(previous)) {
        bullets[bullets.length - 1] = `${previous} ${line}`;
      } else {
        bullets.push(line);
      }
    }

    return bullets;
  }
}

export const googleSectionExtractor = new GoogleSectionExtractor();
