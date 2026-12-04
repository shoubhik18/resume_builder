import { describe, it, expect } from "vitest";
import { validateResumeDocument, isLikelyResume } from "./resume-validator";

describe("Resume Document Validator (Non-Resume Detection)", () => {
  it("approves legitimate experienced candidate resumes", () => {
    const resumeText = `
      John Doe
      john.doe@example.com | (555) 123-4567 | San Francisco, CA | linkedin.com/in/johndoe

      PROFESSIONAL SUMMARY
      Results-driven Software Engineer with 4 years of experience building distributed systems in TypeScript, Node.js, and React.

      EXPERIENCE
      Senior Frontend Engineer | TechNova Inc. | 2021 - Present
      - Led development of customer dashboard serving 50k DAU.
      - Optimized rendering pipeline reducing latency by 40%.

      EDUCATION
      B.S. in Computer Science | University of California, Berkeley | 2017 - 2021
      GPA: 3.8/4.0

      SKILLS
      TypeScript, React, Node.js, PostgreSQL, Docker, AWS, Git
    `;

    const result = validateResumeDocument(resumeText, "john_doe_resume.pdf");
    expect(result.isResume).toBe(true);
    expect(result.detectedDocType).toBe("resume");
    expect(result.detectedSections).toContain("experience");
    expect(result.detectedSections).toContain("education");
    expect(result.detectedSections).toContain("skills");
    expect(result.hasContactInfo).toBe(true);
  });

  it("approves fresher/student resumes with no formal experience", () => {
    const studentResume = `
      Sree Varshini
      sree.varshini@example.com | +91 9876543210 | Bangalore, India | github.com/sreevarshini

      CAREER OBJECTIVE
      Passionate Computer Science graduate seeking an entry-level Software Developer role to leverage expertise in Full Stack Development.

      EDUCATION
      B.Tech in Computer Science and Engineering | 2020 - 2024
      Vellore Institute of Technology | CGPA: 8.9/10

      PROJECTS
      AI Resume Builder & ATS Scorer
      - Engineered full-stack Next.js and Node.js application with AI parsing.
      - Integrated PostgreSQL with Drizzle ORM.

      TECHNICAL SKILLS
      Languages: Java, Python, JavaScript, TypeScript
      Frameworks: React, Next.js, Express.js
      Databases: PostgreSQL, MongoDB
    `;

    const result = validateResumeDocument(studentResume, "varshini_cv.pdf");
    expect(result.isResume).toBe(true);
    expect(result.detectedDocType).toBe("resume");
    expect(isLikelyResume(studentResume)).toBe(true);
  });

  it("rejects invoice / billing documents with clear error message", () => {
    const invoiceText = `
      TAX INVOICE
      Invoice Number: INV-2024-00891
      Invoice Date: October 14, 2024
      Due Date: November 14, 2024

      Bill To:
      Acme Corporation
      123 Industrial Way, Suite 400
      Chicago, IL 60601

      Description           Qty    Unit Price    Line Total
      Cloud Hosting Plan     1      $499.00       $499.00
      Database Backup SLA    1      $150.00       $150.00

      Subtotal: $649.00
      Tax (10%): $64.90
      Amount Due: $713.90

      Payment Terms: Net 30. Remit payment to billing@cloudservices.com.
    `;

    const result = validateResumeDocument(invoiceText, "invoice_october.pdf");
    expect(result.isResume).toBe(false);
    expect(result.detectedDocType).toBe("invoice");
    expect(result.reason).toContain("invoice or bill");
    expect(result.reason).toContain("Cannot analyze");
    expect(result.reason).toContain("correct resume");
  });

  it("rejects bank statements with clear error message", () => {
    const bankStatement = `
      FIRST NATIONAL BANK - ACCOUNT STATEMENT
      Statement Period: 01/09/2024 to 30/09/2024
      Account Number: *******4921
      IFSC Code: FNBK0001234

      Account Summary:
      Opening Balance: $5,240.10
      Total Deposits: $3,500.00
      Total Withdrawals: $2,150.80
      Closing Balance: $6,589.30

      Transaction History:
      02/09/2024  Payroll Deposit       +$3,500.00
      05/09/2024  ATM Withdrawal         -$200.00
      12/09/2024  Electric Utility       -$145.20
    `;

    const result = validateResumeDocument(bankStatement, "bank_statement.pdf");
    expect(result.isResume).toBe(false);
    expect(result.detectedDocType).toBe("bank_statement");
    expect(result.reason).toContain("bank or financial statement");
    expect(result.reason).toContain("Cannot analyze");
  });

  it("rejects legal contracts / non-disclosure agreements", () => {
    const ndaText = `
      MUTUAL NON-DISCLOSURE AGREEMENT
      This Agreement is entered into on this 1st day of October, 2024, by and between
      Party A ("Disclosing Party") and Party B ("Receiving Party").

      WHEREAS, the parties desire to explore a business relationship.
      NOW, THEREFORE, the parties hereto agree as follows:
      1. Confidential Information definition.
      2. Obligations of Confidentiality.
      3. Governing Law and Jurisdiction.
      4. Indemnification and Remedies.
      IN WITNESS WHEREOF, the authorized representatives have executed this Agreement.
    `;

    const result = validateResumeDocument(ndaText, "nda_agreement.pdf");
    expect(result.isResume).toBe(false);
    expect(result.detectedDocType).toBe("contract");
    expect(result.reason).toContain("legal contract or agreement");
    expect(result.reason).toContain("Cannot analyze");
  });

  it("rejects standalone course completion certificates", () => {
    const certificateText = `
      CERTIFICATE OF COMPLETION
      This is to certify that
      Jane Smith
      has successfully completed the course
      "Advanced Machine Learning with Deep Neural Networks"
      on October 10, 2024.

      Certificate ID: CERT-894721-AI
      Presented by Online Learning Academy.
    `;

    const result = validateResumeDocument(certificateText, "ml_certificate.pdf");
    expect(result.isResume).toBe(false);
    expect(result.detectedDocType).toBe("certificate");
    expect(result.reason).toContain("certificate or diploma");
    expect(result.reason).toContain("Cannot analyze");
  });

  it("rejects academic research papers", () => {
    const paperText = `
      A Novel Transformer Architecture for Latency-Constrained Edge Devices

      Abstract
      Large language models require substantial computational resources. In this paper, we propose
      a lightweight quantization scheme achieving 3x speedup on mobile devices.
      Keywords: deep learning, quantization, edge computing

      1. Introduction
      Recent advances in transformer networks have revolutionized natural language understanding...

      2. Related Work
      Previous literature has explored post-training pruning...

      3. Methodology
      We formulate the pruning objective as an integer linear programming problem...

      References [1] Vaswani et al., "Attention is All You Need", 2017.
    `;

    const result = validateResumeDocument(paperText, "research_paper.pdf");
    expect(result.isResume).toBe(false);
    expect(result.detectedDocType).toBe("academic_paper");
    expect(result.reason).toContain("academic research paper");
    expect(result.reason).toContain("Cannot analyze");
  });

  it("rejects empty or unreadable text documents", () => {
    const emptyResult = validateResumeDocument("", "blank.pdf");
    expect(emptyResult.isResume).toBe(false);
    expect(emptyResult.detectedDocType).toBe("empty");
    expect(emptyResult.reason).toContain("Cannot analyze");

    const shortResult = validateResumeDocument("Hello world test test", "short.pdf");
    expect(shortResult.isResume).toBe(false);
    expect(shortResult.detectedDocType).toBe("empty");
    expect(shortResult.reason).toContain("Cannot analyze");
  });

  it("rejects general unrelated prose/essay without resume structure", () => {
    const essayText = `
      The History of Renewable Solar Energy in Northern Europe

      Solar photovoltaic systems have expanded rapidly across Scandinavian territories over the past
      two decades. Driven by progressive government subsidies and climate initiatives, installations
      have surpassed expectations despite lower annual irradiance compared to southern regions.

      Community initiatives and decentralized microgrids have demonstrated high resiliency during
      winter peak hours. Future projections indicate a 25% increase in installed capacity by 2030.
    `;

    const result = validateResumeDocument(essayText, "essay.pdf");
    expect(result.isResume).toBe(false);
    expect(result.detectedDocType).toBe("general_document");
    expect(result.reason).toBe("Cannot analyze: Please upload a correct resume PDF.");
  });
});
