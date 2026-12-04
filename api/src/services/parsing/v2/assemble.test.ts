import { describe, expect, it } from "vitest";
import { promoteCompanyFromLeadBullet } from "./assemble";

describe("promoteCompanyFromLeadBullet", () => {
  it("lifts org, city, country from the first bullet when company is missing", () => {
    const bullets = [
      "Aideas Tech Solutions Pvt. Ltd., Hyderabad, India",
      "Built APIs with Node.js",
    ];
    const out = promoteCompanyFromLeadBullet(null, null, bullets);
    expect(out.company).toBe("Aideas Tech Solutions Pvt. Ltd.");
    expect(out.location).toBe("Hyderabad, India");
    expect(out.bullets).toEqual(["Built APIs with Node.js"]);
  });

  it("leaves bullets unchanged when company is already set", () => {
    const bullets = ["Acme Corp, Austin, USA", "Did work"];
    const out = promoteCompanyFromLeadBullet("Acme Corp", null, bullets);
    expect(out.bullets).toEqual(bullets);
  });
});