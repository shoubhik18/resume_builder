import { GOOGLE_FIXTURES, loadRawJobFixture } from "../../__fixtures__/loadRawJobFixture.js";
import { runProviderContractTests } from "../../__fixtures__/runProviderContractTests.js";

import { googleCanonicalProvider } from "./googleCanonicalProvider.js";

runProviderContractTests(
  googleCanonicalProvider,
  GOOGLE_FIXTURES.map((name) => loadRawJobFixture("google", name)),
);
