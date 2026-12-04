import { describe, it, expect } from "vitest";

import { mapSnapshotToLinkedInStructured } from "./map-to-linkedin-structured";

describe("mapSnapshotToLinkedInStructured", () => {
  it("maps work experience descriptions into bullet highlights", () => {
    const snapshot = {
      resume: {
        id: "00000000-0000-4000-8000-000000000001",
        name: "Test Resume",
        targetRole: "Backend Engineer",
        userId: "00000000-0000-4000-8000-000000000099",
      },
      personal: {
        fullName: "Jane Doe",
        email: "jane@example.com",
        linkedin: "https://linkedin.com/in/jane",
      },
      experiences: [
        {
          id: "e1",
          jobTitle: "Engineer",
          company: "Acme",
          description: "Built APIs\n• Improved latency 40%",
          currentlyWorking: true,
        },
      ],
      education: [],
      skills: [{ id: "s1", name: "Node", category: "Backend" }],
      projects: [],
      certifications: [],
      achievements: [],
    } as any;

    const structured = mapSnapshotToLinkedInStructured(snapshot);
    expect(structured.personalInfo.name).toBe("Jane Doe");
    expect(structured.experience[0].highlights.length).toBeGreaterThanOrEqual(1);
    expect(structured.personalInfo.links.some((l) => l.platform === "LinkedIn")).toBe(true);
  });
});