/**
 * Provider-agnostic location parsing.
 */

export interface ParsedLocation {
  city?: string;
  state?: string;
  country?: string;
}

/** English names of every ISO region, plus the short forms postings use. */
const COUNTRY_NAMES: ReadonlySet<string> = (() => {
  const names = new Set<string>([
    "usa", "us", "u.s.", "u.s.a.", "united states of america",
    "uk", "u.k.", "great britain", "england", "scotland", "wales",
    "uae", "korea", "south korea", "czech republic", "turkey", "türkiye",
    "hong kong", "macau", "taiwan", "vietnam", "russia",
  ]);

  const display = new Intl.DisplayNames(["en"], { type: "region" });
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  for (const a of letters) {
    for (const b of letters) {
      const code = `${a}${b}`;

      try {
        const name = display.of(code);

        if (name && name !== code && name !== "Unknown Region") {
          names.add(name.toLowerCase());
        }
      } catch {
        // Not a region code.
      }
    }
  }

  return names;
})();

const isCountry = (part: string) => COUNTRY_NAMES.has(part.toLowerCase());

/**
 * Parses one "City, State, Country" style location.
 *
 *   3+ parts: city, state(s), country
 *   2 parts:  city + country when the second part is a country, else city + state
 *   1 part:   country when it is one, else city
 *
 * Nothing is inferred: "Austin, TX" has no country.
 */
export function parseLocation(text: string): ParsedLocation {
  const parts = text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  const [first, ...rest] = parts;

  if (!first) return {};

  if (rest.length === 0) {
    return isCountry(first) ? { country: first } : { city: first };
  }

  if (rest.length === 1) {
    const [second] = rest as [string];
    return isCountry(second) ? { city: first, country: second } : { city: first, state: second };
  }

  const country = rest[rest.length - 1] as string;
  const state = rest.slice(0, -1).join(", ");

  return { city: first, state, country };
}

/** Parses a ";"- or newline-separated list, skipping "+5 more" placeholders. */
export function parseLocations(text: string): ParsedLocation[] {
  return text
    .split(/[;\n]/)
    .map((part) => part.trim())
    .filter((part) => part && !/^\+\s*\d+\s+more$/i.test(part))
    .map(parseLocation)
    .filter((location) => Object.keys(location).length > 0);
}
