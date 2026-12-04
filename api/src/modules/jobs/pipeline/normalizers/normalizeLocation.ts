import type { Location } from "../schemas/canonicalJob.schema.js";

import {
  normalizeString,
} from "./utils/index.js";

export function normalizeLocation(location: Location): Location {
  return {
    city: normalizeString(location.city),

    state: normalizeString(location.state),

    country: normalizeString(location.country),

    relocation: Boolean(location.relocation),

    visaSponsorship: Boolean(location.visaSponsorship),

    additional: (location.additional ?? [])
      .map((place) => {
        const city = normalizeString(place.city);
        const state = normalizeString(place.state);
        const country = normalizeString(place.country);

        // Keep only the parts the posting stated.
        return {
          ...(city && { city }),
          ...(state && { state }),
          ...(country && { country }),
        };
      })
      .filter((place) => Object.keys(place).length > 0),
  };
}