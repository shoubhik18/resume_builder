import { describe, expect, it } from "vitest";

import { planTable } from "@/db/schema-sync";
import { experiences, resumeEmbeddings, resumes, users } from "@/db/schema";

describe("schema sync plan", () => {
  it("describes the users table with its email column and primary key", () => {
    const plan = planTable(users);
    expect(plan.name).toBe("users");
    expect(plan.createSql).toContain('CREATE TABLE IF NOT EXISTS "users"');
    expect(plan.createSql).toContain('"email" varchar(255)');
    expect(plan.createSql).toContain("PRIMARY KEY");
    expect(plan.uniques.some((unique) => unique.columns.includes("email"))).toBe(true);
  });

  it("keeps literal number, string, and boolean defaults in the column DDL", () => {
    const resumePlan = planTable(resumes);
    expect(resumePlan.createSql).toContain('"completion_percentage" integer DEFAULT 0 NOT NULL');
    expect(resumePlan.createSql).toContain(`"template" varchar(100) DEFAULT 'classic' NOT NULL`);
    expect(resumePlan.defaults).toEqual(
      expect.arrayContaining([
        { column: "completion_percentage", defaultSql: "0" },
        { column: "template", defaultSql: "'classic'" },
      ])
    );

    const experiencePlan = planTable(experiences);
    expect(experiencePlan.createSql).toContain('"currently_working" boolean DEFAULT false NOT NULL');
    expect(experiencePlan.createSql).toContain('"display_order" integer DEFAULT 0 NOT NULL');
    expect(experiencePlan.defaults).toEqual(
      expect.arrayContaining([{ column: "currently_working", defaultSql: "false" }])
    );
  });

  it("stores resume embeddings as a pgvector column", () => {
    const plan = planTable(resumeEmbeddings);
    expect(plan.createSql).toContain('"embedding" vector(1536) NOT NULL');
    expect(plan.foreignKeys.some((key) => key.foreignTable === "resumes" && key.onDelete === "cascade")).toBe(true);
    expect(plan.uniques.some((unique) => unique.columns.includes("resume_id"))).toBe(true);
  });
});
