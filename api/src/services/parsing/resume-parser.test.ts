import { describe, expect, it } from "vitest";

import { analyzeExtractionQuality, convertLegacyToCanonical } from "./grok-resume-parser";
import { parseResumeText } from "./resume-parser";
import { mapCanonicalResumeToDatabaseRows } from "@/services/resume/resume-db-mapper";

describe("parseResumeText", () => {
  it("extracts high-confidence contact data and labeled sections", () => {
    const result = parseResumeText(
      "Alex Doe\nalex@example.com\n+1 555 555 5555\nhttps://linkedin.com/in/alex\n\nSUMMARY\nBackend engineer building reliable services.\n\nSKILLS\nTypeScript, PostgreSQL"
    );
    expect(result.personal.email).toBe("alex@example.com");
    expect(result.personal.linkedin).toContain("linkedin.com");
    expect(result.summary).toContain("Backend engineer");
    expect(result.skills).toEqual([
      { name: "TypeScript", category: "languages" },
      { name: "PostgreSQL", category: "database" },
    ]);
    expect(result.confidence.email).toBe("high");
  });

  it("extracts work experiences and education entries", () => {
    const text = `Jane Smith
jane@example.com
https://github.com/janesmith

EXPERIENCE
Senior Software Engineer - Acme Corp
Jan 2021 - Present
• Engineered distributed microservices in Go and Node.js.
• Improved query throughput by 40%.

Software Developer - Beta Tech
2018 - 2020
• Developed customer-facing React web applications.

EDUCATION
Bachelor of Science in Computer Science - Stanford University
2014 - 2018

SKILLS
React, Node.js, Go, PostgreSQL`;

    const result = parseResumeText(text);
    expect(result.experiences.length).toBeGreaterThanOrEqual(1);
    expect(result.experiences[0].jobTitle).toContain("Senior Software Engineer");
    expect(result.experiences[0].company).toContain("Acme Corp");
    expect(result.education.length).toBeGreaterThanOrEqual(1);
    expect(result.education[0].institution).toContain("Stanford University");
  });

  it("extracts projects, certifications, and languages", () => {
    const text = `Alex Doe
alex@example.com

PROJECTS
Cloud Task Manager - React, TypeScript, Go
• Implemented distributed task queue with Redis and WebSockets.
• Scaled to 50k active daily sessions.

CERTIFICATIONS
AWS Certified Solutions Architect - Amazon Web Services
Certified Kubernetes Administrator

LANGUAGES
English, Spanish, French`;

    const result = parseResumeText(text);
    expect(result.projects.length).toBeGreaterThanOrEqual(1);
    expect(result.projects[0].name).toBe("Cloud Task Manager");
    expect(result.projects[0].technologies).toContain("React");
    expect(result.projects[0].description).toContain("task queue");

    expect(result.certifications.length).toBe(2);
    expect(result.certifications[0].name).toBe("AWS Certified Solutions Architect");
    expect(result.certifications[0].issuer).toBe("Amazon Web Services");
    expect(result.certifications[1].name).toBe("Certified Kubernetes Administrator");

    expect(result.languages).toEqual(["English", "Spanish", "French"]);
  });

  it("handles empty or whitespace-only resume text gracefully", () => {
    const result = parseResumeText("   \n\n   ");
    expect(result.personal.fullName).toBeUndefined();
    expect(result.personal.email).toBeUndefined();
    expect(result.skills).toEqual([]);
    expect(result.experiences).toEqual([]);
    expect(result.education).toEqual([]);
    expect(result.projects).toEqual([]);
    expect(result.certifications).toEqual([]);
    expect(result.languages).toEqual([]);
    expect(result.confidence.email).toBe("low");
  });

  it("handles resume without explicit section headers", () => {
    const text = "John Doe\njohn@example.com\n555-123-4567\nJust some notes without formal headers.";
    const result = parseResumeText(text);
    expect(result.personal.email).toBe("john@example.com");
    expect(result.personal.phone).toBe("555-123-4567");
    expect(result.experiences).toEqual([]);
    expect(result.education).toEqual([]);
  });

  it("parses multi-page resumes cleanly across page boundaries and extracts achievements", () => {
    const multiPageText = `Alice Wonderland
alice@wonderland.io
+1 555 999 8888
https://linkedin.com/in/alice

SUMMARY
Principal Architect with 8+ years experience scaling cloud services.

EXPERIENCE
Staff Engineer - Cloud Scale Inc.
2021 - Present
• Designed distributed caching architecture reducing latency by 45%.
• Led a cross-functional squad of 8 engineers.

Page 1 of 2

EXPERIENCE (CONTINUED)
Senior Software Engineer - DataCore Systems
2018 - 2021
• Engineered data ingestion pipelines processing 2M events/sec.

-- 2 of 2 --

ACHIEVEMENTS
First Place Hackathon Winner - Global AI Challenge
Employee of the Year - Cloud Scale Inc.`;

    const result = parseResumeText(multiPageText);
    expect(result.personal.fullName).toBe("Alice Wonderland");
    expect(result.personal.email).toBe("alice@wonderland.io");
    expect(result.experiences.length).toBe(2);
    expect(result.experiences[0].jobTitle).toContain("Staff Engineer");
    expect(result.experiences[1].jobTitle).toContain("Senior Software Engineer");
    expect(result.achievements.length).toBe(2);
    expect(result.achievements[0].title).toBe("First Place Hackathon Winner");
    expect(result.achievements[0].organization).toBe("Global AI Challenge");
    expect(result.achievements[1].title).toBe("Employee of the Year");
  });

  it("accurately parses multi-column resume headers, implicit summary, dense education and label contacts", () => {
    const rawText = `+919573455716
Hyderabad, Telangana
venkataganesh5545@gmail.com
KONDA VENKATA GANESH
Python AI Engineer | GenAI Github:GaneshGani1234
LinkedIn:Konda Venkata Ganesh
Python AI Engineer with 2+ years of experience building production-grade AI, Machine Learning,automation and backend applications using Python.Experienced in Generative AI,LLMs,Retrieval-Augmented Generation (RAG),semantic search,embeddings,vector databases,NLP and REST APIs.Hands-on experience developing AI-driven automation solutions and machine learning pipelines for enterprise infrastructure environments.Proven track record of reducing manual effort,improving system reliability and delivering scalable AI solutions.

EDUCATION
B.E,Information Technology (IT), Chaitanya Bharathi Institute of Technology(CBIT) CGPA: 8.95/10 | 2020-2024
Board of Intermediate MPC, Narayana Junior College Marks: 960/1000 | 2018-2020

WORK EXPERIENCE
Python AI Engineer | CLOUD4C (Part of Capgemini) Feb 2024 – Present
• Developed a production-grade Retrieval-Augmented Generation (RAG) system using Python, FAISS vector indexing, LLM embeddings, and semantic search.

SKILLS
Programming : Python, SQL, Data Structures and Algorithms
Backend & APIs : FastAPI, Flask, Django, REST APIs
AI / ML : Machine Learning, NLP, Scikit-learn
Generative AI : LLMs,Generative AI,RAG,Prompt Engineering,Embeddings,Semantic Search
Vector Databases : FAISS, Vector Databases
Data & Cloud : Pandas, NumPy, Azure, Databricks

PROJECTS
GenAI-Powered Storage Assistant (RAG-Based Knowledge and Query System)
• Designed and implemented a Retrieval-Augmented Generation (RAG) application using Python, LLMs, embeddings, FAISS, and semantic search.`;

    const result = parseResumeText(rawText);
    expect(result.personal.fullName).toBe("KONDA VENKATA GANESH");
    expect(result.personal.professionalTitle).toBe("Python AI Engineer | GenAI");
    expect(result.personal.location).toBe("Hyderabad, Telangana");
    expect(result.personal.email).toBe("venkataganesh5545@gmail.com");
    expect(result.personal.phone).toBe("+919573455716");
    expect(result.personal.github).toBe("https://github.com/GaneshGani1234");
    expect(result.personal.linkedin).toBe("https://linkedin.com/in/konda-venkata-ganesh");
    expect(result.summary).toContain("Python AI Engineer with 2+ years of experience");

    expect(result.education.length).toBe(2);
    expect(result.education[0].degree).toBe("B.E");
    expect(result.education[0].institution).toContain("Chaitanya Bharathi Institute of Technology");
    expect(result.education[0].fieldOfStudy).toBe("Information Technology (IT)");
    expect(result.education[0].gpa).toBe("CGPA: 8.95/10");
    expect(result.education[0].startDate).toBe("2020");
    expect(result.education[0].endDate).toBe("2024");

    expect(result.education[1].degree).toBe("Intermediate");
    expect(result.education[1].institution).toBe("Narayana Junior College");
    expect(result.education[1].fieldOfStudy).toBe("MPC");
    expect(result.education[1].gpa).toBe("Marks: 960/1000");

    expect(result.experiences.length).toBe(1);
    expect(result.experiences[0].jobTitle).toBe("Python AI Engineer");
    expect(result.experiences[0].company).toContain("CLOUD4C");

    expect(result.projects.length).toBe(1);
    expect(result.projects[0].name).toContain("GenAI-Powered Storage Assistant");

    const categories = result.skills.map((s) => s.category);
    expect(categories).toContain("languages");
    expect(categories).toContain("backend");
    expect(categories).toContain("ai");
    expect(categories).toContain("database");
    expect(categories).toContain("cloud");
  });

  it("extracts linkedin from embedded PDF links when visible text is just 'lnkedin' or 'Linkedin'", () => {
    const text = `Andey Harini
Visakhapatnam, Andhra Pradesh — +91-7416724889 — andeyharini07@gmail.com
lnkedin

PROFESSIONAL SUMMARY
Recent Computer Science graduate with hands-on AI/ML experience.`;

    const embeddedLinks = [
      "mailto:andeyharini07@gmail.com",
      "https://www.linkedin.com/in/andey-harini-70a49a368/",
    ];

    const result = parseResumeText(text, embeddedLinks);
    expect(result.personal.fullName).toBe("Andey Harini");
    expect(result.personal.email).toBe("andeyharini07@gmail.com");
    expect(result.personal.phone).toContain("7416724889");
    expect(result.personal.linkedin).toBe("https://www.linkedin.com/in/andey-harini-70a49a368");
  });

  it("extracts linkedin with domain or label typos like 'lnkedin.com' or 'lnkedin: username'", () => {
    const text1 = `Alex Doe
alex@example.com
lnkedin.com/in/alex-doe
SKILLS
Python, Java`;

    const result1 = parseResumeText(text1);
    expect(result1.personal.linkedin).toBe("https://lnkedin.com/in/alex-doe");

    const text2 = `Alex Doe
alex@example.com
lnkedin: alex-doe-dev
SKILLS
Python, Java`;

    const result2 = parseResumeText(text2);
    expect(result2.personal.linkedin).toBe("https://linkedin.com/in/alex-doe-dev");
  });

  it("correctly parses multi-job, multi-project resume with wrapped lines, professional title, and soft skills", () => {
    const text = `Aseem Faras
aseemfaras18@gmail.com | +91 9373548181 | LinkedIn: linkedin.com/in/aseemfaras | GitHub: github.com/aseemfaras

Summary
Motivated and detail-oriented Devops Engineer with hands-on experience in cloud computing, automation, and infrastructure as code. Passionate about designing scalable and secure cloud solutions with DevOps methodologies.

Technical Skills
• Cloud Platforms: AWS (EC2, S3, RDS, IAM, VPC, CloudWatch, ECS, EKS), Azure (VMs, AKS, Load
Balancer)
• CI/CD & IaC: Jenkins, GitHub Actions, Azure Pipelines, Terraform, Ansible, CloudFormation
• Containers & Orchestration: Docker, Kubernetes
• Programming & Scripting: Python, Bash, SQL, Groovy, YAML
• Monitoring & Logging: AWS CloudWatch, Prometheus & Grafana
• Version Control: Git & Github
• Operating Systems: Linux, Windows

Work Experience
DevOps Engineer Aldeas Tech Solutions Pvt. Ltd., Hyderabad
Mar 2026 – Present
• Worked on designing production-grade CI/CD pipelines to automatically deploy applications in dev, QA, and production environments using GitHub Actions.
• Configured pipelines to trigger on new code pushes, run different validation tests, and deploy after approval gates were passed.
• Achieved zero downtime through rolling and blue-green deployment strategies along with other safe release methods.
• Wrote scripts for automated database backups and operational tasks to improve recovery readiness and relia- bility.
• Set up optimized cloud infrastructure for production as well as dev and QA environments using AWS and Azure services aligned to application requirements.
Junior DevOps Engineer KDigital Technologies, Hyderabad
Jan 2025 – Feb 2026
• Designed highly optimized CI/CD pipelines using Jenkins and GitHub Actions to automate build, test, arti- fact packaging, and deployment workflows across environments.
• Used Docker for containerization and Kubernetes for scalable, highly available deployments of applications.
• Implemented Infrastructure as Code using Terraform to provision and manage cloud infrastructure in a re- peatable and version-controlled way.
• Set up optimized cloud infrastructure for production environments and collaborated with cross-functional teams to troubleshoot deployment issues, improve reliability, and reduce downtime.
• Set up monitoring using Prometheus and Grafana for both servers and applications to improve visibility and faster incident detection.
• Followed Agile/Scrum methodologies, tracked progress, and actively participated in daily stand-up meetings.

Projects
Highly Automated CI/CD Pipeline using Jenkins and GitHub Actions
• Designed and implemented a highly automated CI/CD pipeline using Jenkins and GitHub Actions to trigger deployments automatically whenever new code was pushed to the repository.
• Configured the build server to compile, test, and package the application, then pushed versioned Docker images to Amazon ECR for secure artifact management.
• Automated application deployment to the target server using blue-green deployment strategy to achieve safer releases and minimal downtime.

Application Deployment on Amazon EKS
• Deployed and managed a containerized application on Amazon EKS to support scalability, high availability, and resilient application delivery.
• Configured Kubernetes resources such as Pods, Deployments, Services, Ingress, ConfigMaps, and Secrets for production-ready orchestration.
• Integrated AWS services including EC2, IAM, ECR, and Load Balancer to support secure image delivery and application exposure.

Infrastructure Automation for Dev and QA Environments using Terraform
• Developed reusable Terraform modules to provision repetitive Dev and QA environment infrastructure on
AWS in a consistent and version-controlled manner.
• Automated provisioning of core AWS resources such as VPC, public/private subnets, route tables, security groups, EC2 instances, and IAM roles.
• Improved environment consistency, reduced manual configuration effort, and enabled faster environment setup for development and testing teams.

AWS Cost Optimization Project
• Analyzed AWS resource usage and identified opportunities to reduce cloud spend without impacting application performance or availability.
• Optimized infrastructure by right-sizing resources, improving storage usage, and reviewing underutilized services across environments.
• Implemented cost-saving recommendations and monitoring practices to support long-term cloud budget efficiency and operational control.

Education
• Bachelor of Engineering in Computer Science University of Mumbai, 2024
• Diploma in Computer Engineering Dr. D.Y. Patil Polytechnic, 2021

Certifications
• DevOps (Digital Lync, Hyderabad)
• Java Programming (IIT Bombay)
• Python Programming (IIT Bombay)
• SQL (IBM)

Soft Skills
Problem-solving | Team Collaboration | Communication | Adaptability | Time Management`;

    const result = parseResumeText(text);

    // 1. Personal & Professional Title
    expect(result.personal.fullName).toBe("Aseem Faras");
    expect(result.personal.professionalTitle).toBe("DevOps Engineer");
    expect(result.personal.email).toBe("aseemfaras18@gmail.com");
    expect(result.personal.linkedin).toBe("https://linkedin.com/in/aseemfaras");
    expect(result.personal.github).toBe("https://github.com/aseemfaras");
    expect(result.personal.portfolio).toBeUndefined();

    // 2. Experiences - 2 distinct jobs, correctly separated
    expect(result.experiences).toHaveLength(2);
    expect(result.experiences[0].jobTitle).toBe("DevOps Engineer");
    expect(result.experiences[0].company).toContain("Aldeas Tech Solutions");
    expect(result.experiences[0].location).toBe("Hyderabad");
    expect(result.experiences[0].startDate).toBe("Mar 2026");
    expect(result.experiences[0].endDate).toBe("Present");

    expect(result.experiences[1].jobTitle).toBe("Junior DevOps Engineer");
    expect(result.experiences[1].company).toContain("KDigital Technologies");
    expect(result.experiences[1].location).toBe("Hyderabad");
    expect(result.experiences[1].startDate).toBe("Jan 2025");
    expect(result.experiences[1].endDate).toBe("Feb 2026");

    // Word repairs across line breaks
    expect(result.experiences[0].description).toContain("reliability");
    expect(result.experiences[1].description).toContain("artifact packaging");
    expect(result.experiences[1].description).toContain("repeatable");

    // 3. Projects - exactly 4 projects, wrapped line didn't split into 5th
    expect(result.projects).toHaveLength(4);
    expect(result.projects[0].name).toContain("Highly Automated CI/CD Pipeline");
    expect(result.projects[1].name).toContain("Application Deployment on Amazon EKS");
    expect(result.projects[2].name).toContain("Infrastructure Automation for Dev and QA Environments");
    expect(result.projects[3].name).toContain("AWS Cost Optimization Project");

    // 4. Skills & Certifications
    const skillNames = result.skills.map((s) => s.name);
    expect(skillNames).toContain("Load Balancer");
    expect(skillNames).not.toContain("Balancer");

    // Soft skills are not in certifications
    expect(result.certifications.map((c) => c.name)).not.toContain("Soft Skills");
    expect(result.certifications).toHaveLength(4);
  });

  it("does not pollute company with Full-Time/date pipe fragments or treat location as a bullet", () => {
    const text = `Varshini Reddy
varshini@example.com

EXPERIENCE
Software Engineer | Acme Labs | Full-Time | July 2024 - Present
Hyderabad, India
• Built REST APIs with Node.js and PostgreSQL.
• Improved deployment reliability by 30%.

Intern | Beta Soft | Internship | Jan 2024 - June 2024
• Assisted with React frontend features.

EDUCATION
B.Tech Computer Science - Osmania University | 2020 - 2024
Hyderabad, India

PROJECTS
Resume Analyzer | React, Node.js
• Parsed resumes into structured JSON for ATS scoring.`;

    const result = parseResumeText(text);
    expect(result.experiences.length).toBeGreaterThanOrEqual(1);
    const first = result.experiences[0];
    expect(first.company).not.toMatch(/Full[- ]?Time/i);
    expect(first.company).not.toMatch(/July|2024|Present/i);
    expect(first.company).toContain("Acme");
    expect(first.jobTitle).toContain("Software Engineer");
    expect(first.location || "").toMatch(/Hyderabad/i);
    expect(first.description || "").not.toMatch(/^\s*•\s*Hyderabad/i);
    expect(first.description || "").toContain("REST APIs");

    expect(result.education.length).toBeGreaterThanOrEqual(1);
    expect(result.education[0].institution).toMatch(/Osmania/i);

    expect(result.projects.length).toBeGreaterThanOrEqual(1);
    expect(result.projects[0].name).toContain("Resume Analyzer");
  });

  it("keeps a tech stack out of the client line and a company out of technologies", () => {
    const text = `Alex Doe
alex@example.com

PROJECTS
Customer Relationship Management (CRM) System
• Developed the user module and the order APIs.
• Tech Stack: Next.js + Node.js + AG Grid + PostgreSQL
Technologies: Nagarjuna Steels

Collaborative Notes Editor Application
• Technologies: React, Node.js
• Designed the editor.`;

    const result = parseResumeText(text);
    expect(result.projects[0].name).toContain("Customer Relationship Management");
    expect(result.projects[0].technologies).toContain("Next.js");
    expect(result.projects[0].technologies).toContain("Node.js");
    expect(result.projects[0].technologies).toContain("AG Grid");
    expect(result.projects[0].technologies).toContain("PostgreSQL");
    expect(result.projects[0].technologies).not.toContain("Nagarjuna");
    expect(result.projects[0].organization).toBe("Nagarjuna Steels");
    expect(result.projects[0].description).not.toContain("Tech Stack");
    expect(result.projects[0].description).not.toContain("Nagarjuna");

    expect(result.projects[1].technologies).toContain("React");
    expect(result.projects[1].technologies).toContain("Node.js");
    expect(result.projects[1].organization).toBeUndefined();

    const canonical = convertLegacyToCanonical(text, analyzeExtractionQuality(text, 1));
    const mapped = mapCanonicalResumeToDatabaseRows(canonical, "00000000-0000-4000-8000-000000000001");
    expect(mapped.projects[0].organization).toBe("Nagarjuna Steels");
    expect(mapped.projects[0].technologies).toContain("Next.js");
    expect(mapped.projects[0].technologies).toContain("PostgreSQL");
    expect(mapped.projects[0].technologies).not.toContain("Nagarjuna");
    expect(mapped.projects[1].organization).toBeNull();
    expect(mapped.projects[1].technologies).toContain("React");
  });
});