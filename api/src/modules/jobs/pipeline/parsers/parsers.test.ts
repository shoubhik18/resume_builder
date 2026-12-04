import { describe, expect, it } from "vitest";

import { parseEducation } from "./education.js";
import { parseYearsOfExperience } from "./experience.js";
import { parseEmploymentType, parseWorkMode } from "./jobType.js";
import { parseLocation, parseLocations } from "./location.js";
import { parseCompensation } from "./salary.js";

/* ============================================================================
 * parseCompensation — every expected value is read off the input by hand.
 * ==========================================================================*/

describe("parseCompensation", () => {
  it("reads a Google USD line with its region, bonus and equity", () => {
    expect(
      parseCompensation("US: $174000 - $252000 (USD) + 15% bonus target + equity + benefits"),
    ).toEqual({
      ranges: [{ region: "US", currency: "USD", min: 174000, max: 252000 }],
      bonus: true,
      equity: true,
    });
  });

  it("reads a EUR range", () => {
    expect(
      parseCompensation("Ireland: €76000 - €77500 (EUR) + 35% bonus target + equity + benefits")
        .ranges,
    ).toEqual([{ region: "Ireland", currency: "EUR", min: 76000, max: 77500 }]);
  });

  it("reads a PLN range written with zł", () => {
    expect(
      parseCompensation("Poland: zł364000 - zł373000 (PLN) + 15% bonus target + equity + benefits")
        .ranges,
    ).toEqual([{ region: "Poland", currency: "PLN", min: 364000, max: 373000 }]);
  });

  it("returns every range when a posting lists several, in posting order", () => {
    const text =
      "The typical base pay range for this role across the U.S. is USD $98,300 - $193,200 per year. " +
      "There is a different range applicable to specific work locations, within the San Francisco Bay area " +
      "and New York City metropolitan area, and the base pay range for this role in those locations is " +
      "USD $127,200 - $208,800 per year.";

    expect(parseCompensation(text).ranges).toEqual([
      { currency: "USD", min: 98300, max: 193200, period: "Yearly" },
      { currency: "USD", min: 127200, max: 208800, period: "Yearly" },
    ]);
  });

  it("does not assume USD for a bare $ or a period that is not stated", () => {
    expect(parseCompensation("$120k–$150k").ranges).toEqual([{ min: 120000, max: 150000 }]);
  });

  it("reads GBP per annum with 'to' as the separator", () => {
    expect(parseCompensation("£45,000 to £55,000 per annum").ranges).toEqual([
      { currency: "GBP", min: 45000, max: 55000, period: "Yearly" },
    ]);
  });

  it("reads Indian digit grouping", () => {
    expect(parseCompensation("₹18,00,000 - ₹25,00,000").ranges).toEqual([
      { currency: "INR", min: 1800000, max: 2500000 },
    ]);
  });

  it("reads an hourly range with decimals", () => {
    expect(parseCompensation("$45.50 - $60.00/hr").ranges).toEqual([
      { min: 45.5, max: 60, period: "Hourly" },
    ]);
  });

  it("reads dot-grouped European thousands", () => {
    expect(parseCompensation("€76.000 - €80.000").ranges).toEqual([
      { currency: "EUR", min: 76000, max: 80000 },
    ]);
  });

  it("reads CA$ as CAD", () => {
    expect(parseCompensation("CA$90,000 - CA$110,000").ranges).toEqual([
      { currency: "CAD", min: 90000, max: 110000 },
    ]);
  });

  it.each([
    ["no pay line", "Individual pay is determined by factors including job-related skills."],
    ["a year range", "Our 2020 - 2024 strategy delivered growth."],
    ["an age range", "Open to candidates aged 18 - 25 years."],
    ["a percentage", "Up to 15% - 20% travel required."],
  ])("finds no salary in %s", (_label, text) => {
    expect(parseCompensation(text)).toEqual({ ranges: [], bonus: false, equity: false });
  });

  it("only reads bonus and equity from a pay line, not from boilerplate", () => {
    const text =
      "Equity is granted exclusively and discretionarily by Alphabet Inc.\n" +
      "We offer a signing bonus to some candidates.";

    expect(parseCompensation(text)).toEqual({ ranges: [], bonus: false, equity: false });
  });
});

/* ============================================================================
 * parseYearsOfExperience
 * ==========================================================================*/

describe("parseYearsOfExperience", () => {
  it.each([
    [
      "the largest stated minimum across lines",
      [
        "Bachelor's degree or equivalent practical experience.",
        "5 years of experience in object-oriented programming with Java, C++, or Python.",
        "3 years of experience testing, maintaining, or launching software products.",
        "1 year of experience with software design and architecture.",
      ],
      5,
    ],
    ["a plus sign", ["5+ years of experience in sales."], 5],
    ["the low end of a range", ["3-5 years of experience in data analysis."], 3],
    ["'at least'", ["At least 2 years of experience in accounting."], 2],
    [
      "the primary requirement, not the advanced-degree alternative",
      [
        "8 years of industry experience in digital advertising, or 6 years of experience with an advanced degree.",
      ],
      8,
    ],
    ["a number word", ["Two years of experience in retail."], 2],
    [
      "a later line",
      ["Ability to lift/move 50lb (23kg) of equipment.", "10 years of experience leading negotiations."],
      10,
    ],
  ])("reads %s", (_label, lines, years) => {
    expect(parseYearsOfExperience(lines)).toBe(years);
  });

  it.each([
    ["no number", ["Experience with performing component-level repairs."]],
    ["months, not years", ["Manage the relationship for another 6 months."]],
    ["no lines", []],
  ])("returns undefined for %s", (_label, lines) => {
    expect(parseYearsOfExperience(lines)).toBeUndefined();
  });
});

/* ============================================================================
 * parseEducation
 * ==========================================================================*/

describe("parseEducation", () => {
  it("returns the first line that names a degree, wherever it is", () => {
    expect(
      parseEducation([
        "Experience with performing component-level repairs and troubleshooting.",
        "Bachelor's degree or equivalent practical experience.",
      ]),
    ).toBe("Bachelor's degree or equivalent practical experience.");
  });

  it.each([
    ["a curly apostrophe", "Master’s degree or PhD in Engineering, Computer Science, or other technical related field."],
    ["BS/MS", "BS/MS in Computer Science or related field."],
    ["PhD", "PhD in Machine Learning or a related field."],
    ["equivalent practical experience", "Equivalent practical experience in network operations."],
  ])("recognizes %s", (_label, line) => {
    expect(parseEducation([line])).toBe(line);
  });

  it.each([
    ["an experience line", ["Experience in planning, delivering, and executing digital marketing campaigns."]],
    ["a certificate", ["Completion of the online Google IT Support Professional Certificate program."]],
    [
      "an advanced-degree alternative inside a years line",
      ["8 years of experience in sales, or 6 years of experience with an advanced degree."],
    ],
    ["no lines", []],
  ])("returns undefined for %s", (_label, lines) => {
    expect(parseEducation(lines)).toBeUndefined();
  });
});

/* ============================================================================
 * parseLocation / parseLocations
 * ==========================================================================*/

describe("parseLocation", () => {
  it.each([
    ["Addison, TX, USA", { city: "Addison", state: "TX", country: "USA" }],
    ["Bengaluru, Karnataka, India", { city: "Bengaluru", state: "Karnataka", country: "India" }],
    ["Dublin, Ireland", { city: "Dublin", country: "Ireland" }],
    ["Seoul, South Korea", { city: "Seoul", country: "South Korea" }],
    ["London, UK", { city: "London", country: "UK" }],
    ["Warsaw, Poland", { city: "Warsaw", country: "Poland" }],
    ["Austin, TX", { city: "Austin", state: "TX" }],
    ["Singapore", { country: "Singapore" }],
    ["", {}],
  ])("%j", (text, expected) => {
    expect(parseLocation(text)).toEqual(expected);
  });
});

describe("parseLocations", () => {
  it("splits a semicolon list into separate locations", () => {
    expect(parseLocations("Kirkland, WA, USA; Addison, TX, USA; New York, NY, USA")).toEqual([
      { city: "Kirkland", state: "WA", country: "USA" },
      { city: "Addison", state: "TX", country: "USA" },
      { city: "New York", state: "NY", country: "USA" },
    ]);
  });

  it("ignores '+N more' placeholders", () => {
    expect(parseLocations("Beijing, China; Shanghai, China; +5 more")).toEqual([
      { city: "Beijing", country: "China" },
      { city: "Shanghai", country: "China" },
    ]);
  });
});

/* ============================================================================
 * parseEmploymentType / parseWorkMode
 * ==========================================================================*/

describe("parseEmploymentType", () => {
  it.each([
    ["", "Software Engineering Intern, BS, Summer 2027", "Internship"],
    ["This is a part-time role.", "Barista", "Part-time"],
    ["This is a 12-month contract position.", "Data Analyst", "Contract"],
    ["Full-time position based in Austin.", "Engineer", "Full-time"],
    ["Join our apprenticeship program.", "IT Apprentice", "Apprenticeship"],
    [
      "Alphabet Inc. is your sole contractual partner with respect to equity grants.",
      "Engineer",
      "Other",
    ],
    ["We build products used by billions.", "Engineer", "Other"],
  ])("%j / %j -> %s", (text, title, expected) => {
    expect(parseEmploymentType(text, title)).toBe(expected);
  });
});

describe("parseWorkMode", () => {
  it.each([
    ["This role is fully remote.", "Remote"],
    ["Remote eligible", "Remote"],
    ["This is a hybrid role with 3 days in office.", "Hybrid"],
    ["This role is on-site in Haskell, TX.", "On-site"],
    ["This position requires in-person interviews as part of the hiring process.", "Unknown"],
    ["Experience with remote sensing data.", "Unknown"],
    ["", "Unknown"],
  ])("%j -> %s", (text, expected) => {
    expect(parseWorkMode(text)).toBe(expected);
  });
});
