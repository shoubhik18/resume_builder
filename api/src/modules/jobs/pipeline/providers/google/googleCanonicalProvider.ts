import type { RawJob } from "../../../db/schema.js";

import { PLATFORMS } from "../../../shared/platforms.js";

import type { CanonicalJob } from "../../schemas/canonicalJob.schema.js";
import type { JobCanonicalProvider } from "../../interfaces/jobCannonicalProvider.interface.js";

import { googleSectionExtractor } from "./googleSectionExtractor.js";
import { googleCanonicalMapper } from "./googleCanonicalMapper.js";

class GoogleCanonicalProvider implements JobCanonicalProvider {
  readonly providerId = PLATFORMS.GOOGLE_CAREERS;

  async map(rawJob: RawJob): Promise<CanonicalJob> {
    const sections = googleSectionExtractor.extract(rawJob.rawText);

    return googleCanonicalMapper.toCanonicalJob(
      sections,
      rawJob,
      this.providerId,
    );
  }
}

export const googleCanonicalProvider = new GoogleCanonicalProvider();
