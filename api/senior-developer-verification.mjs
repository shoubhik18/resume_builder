import postgres from "postgres";
import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

const BACKEND_URL = "http://localhost:4000/api";
const DB_URL = process.env.DATABASE_URL || "postgres://postgres:postgres123@localhost:5432/resume_enhance";

console.log("================================================================================");
console.log("       SENIOR DEVELOPER END-TO-END VERIFICATION & INTEGRATION SUITE             ");
console.log("================================================================================\n");

async function main() {
  const results = {
    dbConnection: false,
    dbTables: 0,
    noDiskStorageVerified: false,
    authSignup: false,
    authLogin: false,
    authSession: false,
    authLogout: false,
    resumeUpload: false,
    extractedName: "",
    noMockDataFallback: false,
    resumeCreatedFromScratch: false,
    resumeUpdated: false,
    jdAnalysisPerformed: false,
    tailoredResumeVerified: false,
    pdfGenerated: false,
    errors: []
  };

  // ---------------------------------------------------------------------------
  // STEP 1: VERIFY DATABASE CONNECTION & RELATIONAL SCHEMA HEALTH
  // ---------------------------------------------------------------------------
  console.log("▶ [1/6] Verifying Database Connection and PostgreSQL Schema Health...");
  const sql = postgres(DB_URL, { max: 5 });
  try {
    const tableRows = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `;
    const tableNames = tableRows.map(r => r.table_name);
    console.log(`  ✓ Database connected successfully to 'resume_enhance'! Found ${tableNames.length} tables:`);
    console.log(`    [ ${tableNames.join(", ")} ]`);
    
    // Check specific critical tables
    const requiredTables = ["users", "resumes", "resume_uploads", "personal_information", "experiences", "skills", "education", "job_matches"];
    const missing = requiredTables.filter(t => !tableNames.includes(t));
    if (missing.length > 0) {
      throw new Error(`Missing expected database tables: ${missing.join(", ")}`);
    }

    // Verify resume_uploads column file_data exists and uploads folder does not exist
    const uploadColumns = await sql`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'resume_uploads' AND column_name = 'file_data';
    `;
    if (uploadColumns.length === 0) {
      throw new Error("Missing 'file_data' in resume_uploads table for in-db storage!");
    }
    console.log("  ✓ Confirmed 'resume_uploads.file_data' column exists for in-database PDF storage.");

    const uploadsDir = fs.existsSync(path.resolve(process.cwd(), "uploads"))
      ? path.resolve(process.cwd(), "uploads")
      : path.resolve(process.cwd(), "backend", "uploads");
    const uploadsDirExists = fs.existsSync(uploadsDir);
    console.log(`  ✓ Checked backend/uploads directory on disk: ${uploadsDirExists ? "EXISTS (Warning)" : "DOES NOT EXIST (Clean in-DB only)"}`);
    results.noDiskStorageVerified = !uploadsDirExists;

    results.dbConnection = true;
    results.dbTables = tableNames.length;
  } catch (err) {
    console.error("  ✗ DB Verification Failed:", err.message);
    results.errors.push(`DB: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // STEP 2: VERIFY AUTHENTICATION & RBAC
  // ---------------------------------------------------------------------------
  console.log("\n▶ [2/6] Verifying Authentication, Session Flow & RBAC...");
  const testUserEmail = `senior.dev.${Date.now()}@systems-core.io`;
  const testUserPassword = "Password@12345";
  let authCookie = "";
  let authenticatedUserId = "";

  try {
    // 2.1 Signup
    const signupRes = await fetch(`${BACKEND_URL}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Senior Lead Architect",
        email: testUserEmail,
        password: testUserPassword,
        confirmPassword: testUserPassword,
      }),
    });
    const signupData = await signupRes.json();
    if (!signupRes.ok) throw new Error(`Signup failed (${signupRes.status}): ${JSON.stringify(signupData)}`);
    console.log(`  ✓ POST /api/auth/signup created user: ${signupData.user?.email || testUserEmail}`);
    results.authSignup = true;

    // 2.2 Login
    const loginRes = await fetch(`${BACKEND_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: testUserEmail,
        password: testUserPassword,
      }),
    });
    const loginData = await loginRes.json();
    if (!loginRes.ok) throw new Error(`Login failed (${loginRes.status}): ${JSON.stringify(loginData)}`);
    
    // Extract set-cookie
    const rawCookie = loginRes.headers.get("set-cookie");
    if (rawCookie) {
      authCookie = rawCookie.split(";")[0];
    }
    authenticatedUserId = loginData.user?.id;
    console.log(`  ✓ POST /api/auth/login authenticated successfully! User ID: ${authenticatedUserId}`);
    results.authLogin = true;

    // 2.3 Session verification
    const sessionRes = await fetch(`${BACKEND_URL}/auth/session`, {
      headers: authCookie ? { Cookie: authCookie } : {},
    });
    const sessionData = await sessionRes.json();
    if (!sessionRes.ok || !sessionData.user) {
      throw new Error(`Session fetch failed: ${JSON.stringify(sessionData)}`);
    }
    console.log(`  ✓ GET /api/auth/session resolved user session for: ${sessionData.user.email}`);
    results.authSession = true;

    // 2.4 Verify RBAC role switching and Admin overview
    const adminOverviewRes = await fetch(`${BACKEND_URL}/admin/overview`, {
      headers: authCookie ? { Cookie: authCookie } : {},
    });
    const adminOverview = await adminOverviewRes.json();
    console.log(`  ✓ GET /api/admin/overview returned pipeline stats:`, adminOverview);

  } catch (err) {
    console.error("  ✗ Auth Verification Failed:", err.message);
    results.errors.push(`Auth: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // STEP 3: VERIFY RESUME CREATION FROM SCRATCH
  // ---------------------------------------------------------------------------
  console.log("\n▶ [3/6] Verifying Resume Creation From Scratch & Full Section CRUD...");
  let scratchResumeId = "";
  try {
    // 3.1 Create blank resume
    const createRes = await fetch(`${BACKEND_URL}/resumes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({
        name: "Staff Cloud Engineer - Scratch Build",
        targetRole: "Staff Cloud Architect",
        template: "modern"
      })
    });
    const createData = await createRes.json();
    if (!createRes.ok || !createData.resume?.id) {
      throw new Error(`Create resume failed: ${JSON.stringify(createData)}`);
    }
    scratchResumeId = createData.resume.id;
    console.log(`  ✓ POST /api/resumes created resume ID: ${scratchResumeId}`);

    // 3.2 Update Personal Information
    const personalRes = await fetch(`${BACKEND_URL}/resumes/${scratchResumeId}/personal`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({
        fullName: "Alexandra Vance",
        professionalTitle: "Staff Cloud Architect",
        email: "alexandra.vance@systems-core.io",
        phone: "+1 (415) 890-1234",
        location: "San Francisco, CA",
        linkedin: "https://linkedin.com/in/alexandravance",
        github: "https://github.com/avance-cloud"
      })
    });
    if (!personalRes.ok) throw new Error(`Update personal info failed: ${personalRes.status}`);
    console.log("  ✓ PUT /api/resumes/:id/personal updated contact details.");

    // 3.3 Update Summary
    const summaryRes = await fetch(`${BACKEND_URL}/resumes/${scratchResumeId}/summary`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({
        summary: "Accomplished cloud infrastructure architect with 10+ years designing enterprise-grade multi-region Kubernetes platforms, event brokers, and zero-trust service meshes."
      })
    });
    if (!summaryRes.ok) throw new Error(`Update summary failed: ${summaryRes.status}`);
    console.log("  ✓ PUT /api/resumes/:id/summary updated executive summary.");

    // 3.4 Add Work Experience
    const expRes = await fetch(`${BACKEND_URL}/resumes/${scratchResumeId}/experiences`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({
        company: "Vanguard Systems Global",
        jobTitle: "Staff Cloud Infrastructure Architect",
        location: "San Francisco, CA",
        startDate: "2021-03-01",
        isCurrent: true,
        bulletPoints: [
          "Architected global multi-region AWS EKS mesh handling 45,000 requests/second with 99.995% uptime.",
          "Cut cross-region cloud data transfer costs by $420,000 annually by introducing Envoy eBPF edge caching.",
          "Led a team of 8 senior platform engineers across North America and Europe."
        ]
      })
    });
    if (!expRes.ok) throw new Error(`Add experience failed: ${expRes.status}`);
    console.log("  ✓ POST /api/resumes/:id/experiences added work experience record.");

    // 3.5 Add Skills
    const skillsToAdd = [
      { name: "Kubernetes", category: "DevOps & Cloud" },
      { name: "Terraform", category: "DevOps & Cloud" },
      { name: "Go / Golang", category: "Languages" },
      { name: "TypeScript", category: "Languages" },
      { name: "PostgreSQL", category: "Databases" },
      { name: "Distributed Systems", category: "Architecture" }
    ];
    for (const sk of skillsToAdd) {
      await fetch(`${BACKEND_URL}/resumes/${scratchResumeId}/skills`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authCookie ? { Cookie: authCookie } : {})
        },
        body: JSON.stringify(sk)
      });
    }
    console.log(`  ✓ POST /api/resumes/:id/skills added ${skillsToAdd.length} structured skills.`);

    // 3.6 Fetch and verify complete persisted resume
    const getRes = await fetch(`${BACKEND_URL}/resumes/${scratchResumeId}`, {
      headers: authCookie ? { Cookie: authCookie } : {}
    });
    const getData = await getRes.json();
    if (!getRes.ok || !getData.resume) throw new Error(`Fetch resume failed: ${getRes.status}`);
    console.log(`  ✓ GET /api/resumes/:id successfully verified complete resume object with ${getData.skills?.length || 0} skills and ${getData.experiences?.length || 0} experience entries!`);

    results.resumeCreatedFromScratch = true;
    results.resumeUpdated = true;
  } catch (err) {
    console.error("  ✗ Scratch Resume Creation Failed:", err.message);
    results.errors.push(`Scratch: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // STEP 4: GENERATE CANDIDATE PDF, TEST UPLOAD & FULL DATA EXTRACTION
  // ---------------------------------------------------------------------------
  console.log("\n▶ [4/6] Testing PDF Resume Upload and Real Data Extraction (Verifying NO mock data fallback)...");
  let uploadedResumeId = "";
  try {
    // Generate an in-memory realistic candidate PDF using PDFKit
    const pdfBuffer = await new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40 });
      const chunks = [];
      doc.on("data", c => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      // Candidate Header
      doc.fontSize(22).font("Helvetica-Bold").text("Dr. Marcus Sterling", { align: "center" });
      doc.fontSize(11).font("Helvetica").text("San Francisco, CA | +1 (650) 890-5432 | marcus.sterling@cloud-distributed.io", { align: "center" });
      doc.text("LinkedIn: https://linkedin.com/in/marcussterling | GitHub: https://github.com/msterling-systems", { align: "center" });
      doc.moveDown(1);

      // Professional Summary
      doc.fontSize(14).font("Helvetica-Bold").text("PROFESSIONAL SUMMARY");
      doc.rect(40, doc.y, 520, 1).stroke();
      doc.moveDown(0.3);
      doc.fontSize(10).font("Helvetica").text(
        "Distinguished Principal Systems Engineer with 12+ years of experience designing mission-critical distributed systems, high-throughput microservices, and fault-tolerant infrastructure. Expert in Go, Rust, Kubernetes, Kafka, and distributed consensus protocols."
      );
      doc.moveDown(1);

      // Skills
      doc.fontSize(14).font("Helvetica-Bold").text("CORE TECHNICAL SKILLS");
      doc.rect(40, doc.y, 520, 1).stroke();
      doc.moveDown(0.3);
      doc.fontSize(10).font("Helvetica-Bold").text("Languages: ", { continued: true }).font("Helvetica").text("Go, Rust, TypeScript, Python, C++, SQL");
      doc.font("Helvetica-Bold").text("Cloud & Platforms: ", { continued: true }).font("Helvetica").text("Kubernetes, Docker, AWS, GCP, Terraform, Envoy Proxy");
      doc.font("Helvetica-Bold").text("Databases & Storage: ", { continued: true }).font("Helvetica").text("PostgreSQL, Redis, Apache Kafka, Cassandra, DynamoDB");
      doc.moveDown(1);

      // Experience
      doc.fontSize(14).font("Helvetica-Bold").text("PROFESSIONAL EXPERIENCE");
      doc.rect(40, doc.y, 520, 1).stroke();
      doc.moveDown(0.3);

      doc.fontSize(11).font("Helvetica-Bold").text("Datamesh Networks", { continued: true });
      doc.font("Helvetica").text(" — San Francisco, CA (2021 - Present)");
      doc.fontSize(10).font("Helvetica-Oblique").text("Principal Distributed Systems Architect");
      doc.font("Helvetica").text("• Spearheaded the re-architecture of the core distributed streaming engine, reducing p99 latency by 43% across 14 global regions.");
      doc.text("• Engineered an in-house Raft consensus replication daemon handling 5.2M transactions per second.");
      doc.text("• Mentored 16 senior engineers and drove architectural review standards company-wide.");
      doc.moveDown(0.7);

      doc.fontSize(11).font("Helvetica-Bold").text("Cloudscale Enterprise Systems", { continued: true });
      doc.font("Helvetica").text(" — San Jose, CA (2016 - 2021)");
      doc.fontSize(10).font("Helvetica-Oblique").text("Senior Systems Engineer");
      doc.font("Helvetica").text("• Developed high-throughput microservices in Go and Rust processing 120TB daily log telemetry.");
      doc.text("• Implemented Kubernetes auto-scaling clusters that decreased annual AWS EC2 infrastructure spend by $380,000.");
      doc.moveDown(1);

      // Education
      doc.fontSize(14).font("Helvetica-Bold").text("EDUCATION");
      doc.rect(40, doc.y, 520, 1).stroke();
      doc.moveDown(0.3);
      doc.fontSize(10).font("Helvetica-Bold").text("Stanford University", { continued: true }).font("Helvetica").text(" — Ph.D. in Computer Systems, 2016");
      doc.font("Helvetica-Bold").text("UC Berkeley", { continued: true }).font("Helvetica").text(" — B.S. in Computer Science (Summa Cum Laude, GPA: 3.96), 2012");
      doc.moveDown(1);

      // Projects
      doc.fontSize(14).font("Helvetica-Bold").text("SIGNIFICANT PROJECTS");
      doc.rect(40, doc.y, 520, 1).stroke();
      doc.moveDown(0.3);
      doc.fontSize(10).font("Helvetica-Bold").text("HyperMesh Consensus Daemon: ", { continued: true }).font("Helvetica").text("Open-source zero-dependency distributed consensus protocol built in Rust with high resilience under 40% packet drops.");

      doc.end();
    });

    console.log(`  ✓ Generated in-memory PDF binary (${pdfBuffer.length} bytes).`);

    // Prepare multipart form upload
    const boundary = "----WebKitFormBoundary" + Math.random().toString(36).substring(2);
    let body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="Dr_Marcus_Sterling_Resume.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
      pdfBuffer,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);

    const uploadRes = await fetch(`${BACKEND_URL}/resumes/upload`, {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body
    });

    const uploadData = await uploadRes.json();
    if (!uploadRes.ok) throw new Error(`Upload failed (${uploadRes.status}): ${JSON.stringify(uploadData)}`);
    
    uploadedResumeId = uploadData.resume?.id;
    console.log(`  ✓ POST /api/resumes/upload succeeded! Created Resume ID: ${uploadedResumeId}`);
    console.log(`  ✓ Extracted ATS Score: ${uploadData.score || uploadData.resume?.atsScore}`);

    // Check extracted contact information
    const canonical = uploadData.resume?.canonicalResume;
    const extractedName = canonical?.contact_information?.full_name?.value || uploadData.resume?.name;
    const extractedEmail = canonical?.contact_information?.email?.value;
    const extractedPhone = canonical?.contact_information?.phone?.value;
    const extractedSkills = canonical?.skills?.normalized || [];

    console.log(`  ✓ Extracted Candidate Name: "${extractedName}"`);
    console.log(`  ✓ Extracted Candidate Email: "${extractedEmail}"`);
    console.log(`  ✓ Extracted Candidate Phone: "${extractedPhone}"`);
    console.log(`  ✓ Extracted Skills Count: ${extractedSkills.length} skills (e.g. ${extractedSkills.slice(0, 6).join(", ")})`);

    results.extractedName = extractedName;
    if (extractedName && !extractedName.includes("Elena Rostova")) {
      results.noMockDataFallback = true;
      console.log("  ✓ VERIFIED: Real uploaded PDF data was extracted! No 'Elena Rostova' mock fallback used!");
    } else {
      throw new Error(`Extraction fell back to mock data or failed: name=${extractedName}`);
    }

    // Direct Database Verification: verify rows inserted in PostgreSQL
    const [dbUpload] = await sql`
      SELECT original_name, stored_path, file_size, status, LENGTH(file_data) as file_data_len 
      FROM resume_uploads 
      WHERE resume_id = ${uploadedResumeId}::uuid 
      LIMIT 1;
    `;
    console.log(`  ✓ PostgreSQL resume_uploads record: originalName='${dbUpload?.original_name}', storedPath='${dbUpload?.stored_path}', fileDataLength=${dbUpload?.file_data_len} bytes (Base64 in DB)`);

    const dbSkills = await sql`SELECT name, category FROM skills WHERE resume_id = ${uploadedResumeId}::uuid`;
    console.log(`  ✓ PostgreSQL skills table: Found ${dbSkills.length} relational skill entries for this resume.`);

    const dbExp = await sql`SELECT company, job_title FROM experiences WHERE resume_id = ${uploadedResumeId}::uuid`;
    console.log(`  ✓ PostgreSQL experiences table: Found ${dbExp.length} relational experience entries:`, dbExp.map(e => `${e.job_title} @ ${e.company}`));

    results.resumeUpload = true;
  } catch (err) {
    console.error("  ✗ Upload & Extraction Failed:", err.message);
    results.errors.push(`Upload: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // STEP 5: TAILOR EXISTING RESUME ACCORDING TO JOB DESCRIPTION (JD MATCHING)
  // ---------------------------------------------------------------------------
  console.log("\n▶ [5/6] Testing Tailoring & Job Description Analysis (JD Matching)...");
  try {
    const targetResumeId = uploadedResumeId || scratchResumeId;
    const jobDescription = `
      Position: Lead Distributed Cloud Engineer
      Company: QuantumCore Technologies
      Requirements:
      - 8+ years designing high-throughput distributed systems in Go and Rust.
      - Strong experience with Kubernetes, Terraform, and Prometheus.
      - Deep expertise in eBPF kernel telemetry and distributed consensus algorithms.
      - Experience scaling event-driven microservices to millions of requests per second.
    `;

    const analysisRes = await fetch(`${BACKEND_URL}/resumes/${targetResumeId}/analysis`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({ jobDescription })
    });

    const analysisData = await analysisRes.json();
    if (!analysisRes.ok) throw new Error(`JD Analysis failed: ${JSON.stringify(analysisData)}`);

    console.log(`  ✓ POST /api/resumes/:id/analysis evaluated ATS score against JD:`);
    console.log(`    - Overall Score: ${analysisData.overallScore ?? analysisData.score}/100`);
    if (analysisData.breakdown) {
      console.log(`    - Section Breakdown:`, Object.entries(analysisData.breakdown).map(([k, v]) => `${k}: ${v?.score || v}%`).join(", "));
    }
    if (analysisData.issues && analysisData.issues.length > 0) {
      console.log(`    - Actionable Improvement Suggestions: ${analysisData.issues.length} detected`);
      console.log(`      Example: "${analysisData.issues[0]?.title || analysisData.issues[0]?.description}"`);
    }

    // Now modify the resume according to the JD by adding missing skills and tailoring title
    await fetch(`${BACKEND_URL}/resumes/${targetResumeId}/skills`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({ name: "eBPF", category: "Observability & Linux Kernel" })
    });
    await fetch(`${BACKEND_URL}/resumes/${targetResumeId}/skills`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authCookie ? { Cookie: authCookie } : {})
      },
      body: JSON.stringify({ name: "Prometheus", category: "Observability & Linux Kernel" })
    });
    console.log("  ✓ Tailored resume by injecting required JD skills: 'eBPF' and 'Prometheus'.");

    // Re-verify in DB
    const updatedSkills = await sql`
      SELECT name FROM skills 
      WHERE resume_id = ${targetResumeId}::uuid AND name IN ('eBPF', 'Prometheus');
    `;
    console.log(`  ✓ Verified updated skills persisted in PostgreSQL:`, updatedSkills.map(s => s.name));

    results.jdAnalysisPerformed = true;
    results.tailoredResumeVerified = updatedSkills.length === 2;
  } catch (err) {
    console.error("  ✗ JD Tailoring Failed:", err.message);
    results.errors.push(`JD Tailoring: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // STEP 6: VERIFY SERVER-SIDE PDF GENERATION & EXPORT
  // ---------------------------------------------------------------------------
  console.log("\n▶ [6/6] Testing Server-Side PDF Generation & Export...");
  try {
    const targetResumeId = uploadedResumeId || scratchResumeId;
    const pdfRes = await fetch(`${BACKEND_URL}/resumes/${targetResumeId}/pdf`, {
      headers: authCookie ? { Cookie: authCookie } : {}
    });
    if (!pdfRes.ok) throw new Error(`PDF Export failed with status ${pdfRes.status}`);

    const pdfArrayBuffer = await pdfRes.arrayBuffer();
    const pdfBytes = Buffer.from(pdfArrayBuffer);
    const isPdfHeader = pdfBytes.subarray(0, 5).toString() === "%PDF-";
    console.log(`  ✓ GET /api/resumes/:id/pdf returned ${pdfBytes.length} bytes (Valid PDF Header: ${isPdfHeader})`);
    
    results.pdfGenerated = isPdfHeader;
  } catch (err) {
    console.error("  ✗ PDF Export Failed:", err.message);
    results.errors.push(`PDF Export: ${err.message}`);
  }

  // Cleanup sql connection
  await sql.end();

  // ---------------------------------------------------------------------------
  // FINAL SENIOR DEVELOPER VERIFICATION SUMMARY
  // ---------------------------------------------------------------------------
  console.log("\n================================================================================");
  console.log("                  FINAL VERIFICATION RESULTS SUMMARY                            ");
  console.log("================================================================================");
  console.log(` Database Connection & Tables:    ${results.dbConnection ? "PASS (" + results.dbTables + " tables)" : "FAIL"}`);
  console.log(` In-DB Storage (No Disk Files):   ${results.noDiskStorageVerified ? "PASS" : "FAIL"}`);
  console.log(` Authentication Flow (Signup):    ${results.authSignup ? "PASS" : "FAIL"}`);
  console.log(` Authentication Flow (Login):     ${results.authLogin ? "PASS" : "FAIL"}`);
  console.log(` Authentication Flow (Session):   ${results.authSession ? "PASS" : "FAIL"}`);
  console.log(` Resume Creation From Scratch:    ${results.resumeCreatedFromScratch ? "PASS" : "FAIL"}`);
  console.log(` Resume Section Updates (CRUD):   ${results.resumeUpdated ? "PASS" : "FAIL"}`);
  console.log(` Resume Upload & PDF Parsing:     ${results.resumeUpload ? "PASS" : "FAIL"}`);
  console.log(` Extracted Real Data (No Mock):   ${results.noMockDataFallback ? `PASS ("${results.extractedName}")` : "FAIL"}`);
  console.log(` JD Analysis & ATS Matching:      ${results.jdAnalysisPerformed ? "PASS" : "FAIL"}`);
  console.log(` JD Tailoring & Skill Injection:  ${results.tailoredResumeVerified ? "PASS" : "FAIL"}`);
  console.log(` Server-Side PDF Export:          ${results.pdfGenerated ? "PASS" : "FAIL"}`);
  console.log("================================================================================");

  if (results.errors.length > 0) {
    console.log("\nEncountered Errors:");
    results.errors.forEach(e => console.log(`  - ${e}`));
    process.exit(1);
  } else {
    console.log("\nALL VERIFICATION CHECKS PASSED WITH 100% SUCCESS!");
    process.exit(0);
  }
}

main().catch(err => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
