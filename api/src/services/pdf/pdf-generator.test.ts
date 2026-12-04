import { describe, expect, it } from "vitest";

import { generateResumePdf } from "./pdf-generator";

describe("generateResumePdf", () => {
  const baseSnapshot = {
    resume: {
      id: "test-resume-1",
      userId: "test-user-1",
      title: "Full Stack Engineer Resume",
      targetRole: "Senior Software Engineer",
      template: "classic",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    personal: {
      id: "p1",
      resumeId: "test-resume-1",
      fullName: "Jane Doe",
      email: "jane.doe@example.com",
      phone: "+1 234 567 8900",
      location: "San Francisco, CA",
      professionalTitle: "Staff Software Engineer",
      linkedin: "https://linkedin.com/in/janedoe",
      github: "https://github.com/janedoe",
      portfolio: "https://janedoe.dev",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    summary: {
      id: "s1",
      resumeId: "test-resume-1",
      content: "Accomplished engineer with 8+ years experience designing resilient distributed systems.",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    experiences: [
      {
        id: "e1",
        resumeId: "test-resume-1",
        company: "Tech Corp",
        jobTitle: "Senior Backend Engineer",
        startDate: "2021-01-01",
        endDate: null,
        isCurrent: true,
        location: "Remote",
        description: "• Architected distributed payment processing engine.\n• Reduced p99 latency by 35%.",
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    education: [
      {
        id: "ed1",
        resumeId: "test-resume-1",
        institution: "UC Berkeley",
        degree: "B.S. Computer Science",
        fieldOfStudy: "Computer Science",
        startDate: "2015-09-01",
        endDate: "2019-05-01",
        location: "Berkeley, CA",
        description: "Graduated with honors.",
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    skills: [
      {
        id: "sk1",
        resumeId: "test-resume-1",
        name: "TypeScript",
        category: "Languages",
        proficiency: "expert",
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "sk2",
        resumeId: "test-resume-1",
        name: "PostgreSQL",
        category: "Databases",
        proficiency: "advanced",
        sortOrder: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    projects: [
      {
        id: "pr1",
        resumeId: "test-resume-1",
        name: "High-Throughput Message Broker",
        role: "Lead Maintainer",
        technologies: "Go, Redis, gRPC",
        url: "https://github.com/janedoe/broker",
        startDate: "2023-01-01",
        endDate: "2023-06-01",
        description: "Built high throughput distributed broker processing 100k msg/sec.",
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    certifications: [
      {
        id: "c1",
        resumeId: "test-resume-1",
        name: "AWS Certified Solutions Architect - Professional",
        issuer: "Amazon Web Services",
        issueDate: "2023-08-01",
        credentialId: "AWS-12345",
        credentialUrl: null,
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    achievements: [
      {
        id: "a1",
        resumeId: "test-resume-1",
        title: "Open Source Contributor of the Year",
        type: "award",
        organization: "Linux Foundation",
        date: "2022-11-01",
        description: "Recognized for contributions to cloud native tooling.",
        sortOrder: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "a2",
        resumeId: "test-resume-1",
        title: "Code for Good Volunteer",
        type: "volunteer",
        organization: "Nonprofit Org",
        date: "2021-06-01",
        description: "Mentored aspiring developers.",
        sortOrder: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "a3",
        resumeId: "test-resume-1",
        title: "Distributed Systems at Scale",
        type: "publication",
        organization: "IEEE",
        date: "2020-04-01",
        description: "Published peer-reviewed paper on consensus protocols.",
        sortOrder: 3,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "a4",
        resumeId: "test-resume-1",
        title: "Open Source, Rust, Cloud Computing",
        type: "interest",
        organization: null,
        date: null,
        description: null,
        sortOrder: 4,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    sectionSettings: null,
  };

  async function collectPdfBytes(doc: ReturnType<typeof generateResumePdf>): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err: Error) => reject(err));
    });
  }

  type SnapshotType = Parameters<typeof generateResumePdf>[0];

  it("generates a valid PDF binary starting with %PDF- header", async () => {
    const doc = generateResumePdf(baseSnapshot as unknown as SnapshotType);
    const buffer = await collectPdfBytes(doc);

    expect(buffer.length).toBeGreaterThan(1000);
    // PDF signature check
    const header = buffer.subarray(0, 5).toString("utf-8");
    expect(header).toBe("%PDF-");
  });

  it("supports the 'modern' template styling without error", async () => {
    const modernSnapshot = {
      ...baseSnapshot,
      resume: { ...baseSnapshot.resume, template: "modern" },
    };
    const doc = generateResumePdf(modernSnapshot as unknown as SnapshotType);
    const buffer = await collectPdfBytes(doc);

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
  });

  it("supports the 'minimal' template styling without error", async () => {
    const minimalSnapshot = {
      ...baseSnapshot,
      resume: { ...baseSnapshot.resume, template: "minimal" },
    };
    const doc = generateResumePdf(minimalSnapshot as unknown as SnapshotType);
    const buffer = await collectPdfBytes(doc);

    expect(buffer.length).toBeGreaterThan(1000);
    expect(buffer.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
  });

  it("handles empty / missing resume fields gracefully", async () => {
    const emptySnapshot = {
      resume: {
        id: "test-empty",
        userId: "user-1",
        title: "Empty",
        targetRole: null,
        template: "classic",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      personal: null,
      summary: null,
      experiences: [],
      education: [],
      skills: [],
      projects: [],
      certifications: [],
      achievements: [],
      sectionSettings: null,
    };

    const doc = generateResumePdf(emptySnapshot as unknown as SnapshotType);
    const buffer = await collectPdfBytes(doc);

    expect(buffer.length).toBeGreaterThan(500);
    expect(buffer.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
  });

  it("generates multiple pages when resume content spans across pages", async () => {
    const multiPageSnapshot = {
      ...baseSnapshot,
      resume: {
        ...baseSnapshot.resume,
        professionalSummary: "Distinguished Principal Software Engineer with over 15 years of progressive experience architecting, designing, and operating planet-scale cloud infrastructure, high-throughput microservices, and distributed streaming data pipelines. Proven leader in driving engineering excellence, mentoring global cross-functional engineering organizations, and delivering mission-critical enterprise systems.",
      },
      experiences: [
        ...baseSnapshot.experiences,
        {
          id: "e2",
          resumeId: "test-resume-1",
          company: "CloudScale Systems",
          jobTitle: "Lead Infrastructure Architect",
          startDate: "2018-05-01",
          endDate: "2020-12-31",
          isCurrent: false,
          location: "New York, NY",
          description: "• Engineered highly available Kubernetes clusters serving 10M+ daily active users across global cloud regions.\n• Implemented automated multi-region failover, load balancing, and automated disaster recovery protocols.\n• Mentored a team of 12 software engineers across 3 geographic zones, establishing site reliability standards.",
          sortOrder: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "e3",
          resumeId: "test-resume-1",
          company: "NextGen Media Labs",
          jobTitle: "Senior Full Stack Engineer",
          startDate: "2016-01-01",
          endDate: "2018-04-30",
          isCurrent: false,
          location: "Austin, TX",
          description: "• Developed responsive real-time streaming analytics dashboard in React, Next.js, and Node.js microservices.\n• Optimized database query execution plans and indexing strategies, reducing mean response latency by 40%.\n• Designed and maintained CI/CD automated deployment pipelines with zero-downtime rolling releases.",
          sortOrder: 3,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "e4",
          resumeId: "test-resume-1",
          company: "Pinnacle Software Systems",
          jobTitle: "Software Development Engineer II",
          startDate: "2013-06-01",
          endDate: "2015-12-31",
          isCurrent: false,
          location: "San Jose, CA",
          description: "• Built microservices architecture handling 50k requests/sec using Node.js, Express, and Redis distributed caching.\n• Implemented secure JWT and OAuth2 authentication flows with granular role-based access controls.\n• Led quarterly refactoring sprints improving overall codebase automated test coverage from 62% to 94%.\n• Coordinated with DevOps and QA teams to automate staging deployment verifications and security audits.",
          sortOrder: 4,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "e5",
          resumeId: "test-resume-1",
          company: "Alpha Digital Agency",
          jobTitle: "Associate Software Engineer",
          startDate: "2011-08-01",
          endDate: "2013-05-31",
          isCurrent: false,
          location: "San Francisco, CA",
          description: "• Created interactive frontend user interfaces using modern JavaScript frameworks and responsive CSS styling.\n• Integrated third-party RESTful APIs, Stripe payment processing webhooks, and asynchronous message queues.\n• Resolved cross-browser compatibility issues and optimized Core Web Vitals performance metrics.",
          sortOrder: 5,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "e6",
          resumeId: "test-resume-1",
          company: "Vertex Data Innovations",
          jobTitle: "Junior Software Developer",
          startDate: "2009-06-01",
          endDate: "2011-07-31",
          isCurrent: false,
          location: "Berkeley, CA",
          description: "• Collaborated with product designers to implement pixel-perfect user interfaces and accessible UI components.\n• Wrote unit and integration tests using modern testing libraries to ensure high software reliability.\n• Participated in daily standups, code reviews, and sprint planning sessions in an agile environment.",
          sortOrder: 6,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "e7",
          resumeId: "test-resume-1",
          company: "Enterprise Cloud Foundry",
          jobTitle: "Senior Systems Engineer",
          startDate: "2007-06-01",
          endDate: "2009-05-31",
          isCurrent: false,
          location: "San Jose, CA",
          description: "• Architected high-throughput message processing queues.\n• Implemented telemetry dashboards and system monitors.\n• Reduced operational infrastructure costs by 28%.",
          sortOrder: 7,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "e8",
          resumeId: "test-resume-1",
          company: "Bay Area Networks",
          jobTitle: "Embedded Software Engineer",
          startDate: "2005-01-01",
          endDate: "2007-05-31",
          isCurrent: false,
          location: "Palo Alto, CA",
          description: "• Wrote firmware and kernel drivers for carrier-grade network routers.\n• Conducted timing analysis and performance profiling for real-time protocols.",
          sortOrder: 8,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      projects: [
        ...baseSnapshot.projects,
        {
          id: "pr2",
          resumeId: "test-resume-1",
          name: "Distributed Consensus Engine",
          role: "Creator",
          technologies: "Rust, Raft, WebSockets",
          url: "https://github.com/janedoe/consensus",
          startDate: "2022-01-01",
          endDate: "2022-12-01",
          description: "Implemented a Raft-based consensus protocol with high fault tolerance and snapshotting support.",
          sortOrder: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      certifications: [
        ...baseSnapshot.certifications,
        {
          id: "c2",
          resumeId: "test-resume-1",
          name: "Certified Kubernetes Administrator (CKA)",
          issuer: "Cloud Native Computing Foundation",
          issueDate: "2021-08-01",
          expiryDate: "2024-08-01",
          credentialId: "CKA-987654",
          credentialUrl: null,
          sortOrder: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    };

    const doc = generateResumePdf(multiPageSnapshot as unknown as SnapshotType);
    const buffer = await collectPdfBytes(doc);

    expect(buffer.length).toBeGreaterThan(1000);
    expect((doc as unknown as { pageCount: number }).pageCount).toBe(2);
  });
});
