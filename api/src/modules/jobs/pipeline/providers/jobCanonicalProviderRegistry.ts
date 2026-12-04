import type { JobCanonicalProvider } from "../interfaces/jobCannonicalProvider.interface.js";
import { UnsupportedPlatformError } from "../errors/jobErrors.js";

import { googleCanonicalProvider } from "./google/googleCanonicalProvider.js";

class JobCanonicalProviderRegistry {
  private readonly providers =
    new Map<string, JobCanonicalProvider>();

  constructor() {
    this.register(googleCanonicalProvider);
  }

  private register(provider: JobCanonicalProvider): void {
    this.providers.set(provider.providerId, provider);
  }

  get(
    platform: string,
  ): JobCanonicalProvider {
    const provider =
      this.providers.get(platform);

    if (!provider) {
      throw new UnsupportedPlatformError(platform);
    }

    return provider;
  }
}

export const jobCanonicalProviderRegistry =
  new JobCanonicalProviderRegistry();