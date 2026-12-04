import { chatLinkedInJson, parseJsonFromLlmContent } from './linkedin-llm-chat';
import { NormalizedProfile, ProfileOptimizationMakeover } from './types/linkedin-scoring.types';

// Industry-standard keywords by target role
const ROLE_KEYWORDS_MAP: Record<string, string[]> = {
  'full stack': [
    'React', 'Next', 'TypeScript', 'Node', 'Express', 'PostgreSQL',
    'MongoDB', 'REST APIs', 'GraphQL', 'AWS', 'Docker', 'CI/CD', 'Microservices', 'Git', 'Agile'
  ],
  'frontend': [
    'React', 'Next', 'TypeScript', 'JavaScript (ES6+)', 'Tailwind CSS',
    'Redux Toolkit', 'HTML5/CSS3', 'Responsive Design', 'Web Performance', 'UI/UX', 'Testing (Jest/Cypress)'
  ],
  'backend': [
    'Node', 'Python', 'Go', 'PostgreSQL', 'Redis', 'Docker', 'Kubernetes',
    'System Design', 'Microservices', 'REST & gRPC APIs', 'AWS/GCP', 'Kafka/RabbitMQ', 'Database Optimization'
  ],
  'devops': [
    'Kubernetes', 'Docker', 'Terraform', 'AWS/Azure', 'CI/CD Pipelines',
    'GitHub Actions', 'Prometheus & Grafana', 'Linux Administration', 'Helm', 'IaC', 'Security & Compliance'
  ],
  'product manager': [
    'Product Strategy', 'Agile/Scrum', 'Roadmap Prioritization', 'Data Analytics (SQL/Mixpanel)',
    'User Research', 'A/B Testing', 'Stakeholder Management', 'Go-To-Market (GTM)', 'PRD Writing', 'OKRs'
  ],
  'data scientist': [
    'Python', 'Machine Learning', 'SQL', 'Pandas & NumPy', 'TensorFlow/PyTorch',
    'Statistical Modeling', 'Data Visualization (Tableau)', 'BigQuery', 'Deep Learning', 'NLP', 'Data Pipelines'
  ],
};

function getRoleKeywords(targetRole: string): string[] {
  const lower = targetRole.toLowerCase();
  for (const [key, keywords] of Object.entries(ROLE_KEYWORDS_MAP)) {
    if (lower.includes(key)) {
      return keywords;
    }
  }
  // Generic Tech/Professional fallback
  return [
    'Leadership', 'Cross-Functional Collaboration', 'Process Optimization',
    'Data-Driven Decision Making', 'Agile Methodology', 'Stakeholder Communication',
    'Project Execution', 'Scalability', 'Problem Solving', 'Strategic Planning'
  ];
}

export async function generateProfileOptimizations(
  profile: NormalizedProfile,
  targetJobRole: string = 'Full Stack Developer',
  careerLevel: string = 'Mid-Level'
): Promise<ProfileOptimizationMakeover> {
  const expectedKeywords = getRoleKeywords(targetJobRole);
  const profileSkillsLower = (profile.skills || []).map((s) => s.toLowerCase());

  const presentKeywords = expectedKeywords.filter((k) =>
    profileSkillsLower.some((ps) => ps.includes(k.toLowerCase()) || k.toLowerCase().includes(ps))
  );
  const missingKeywords = expectedKeywords.filter((k) => !presentKeywords.includes(k));

  try {
      const prompt = `You are a world-class executive LinkedIn profile writer and recruiter SEO specialist.
Optimize the supplied LinkedIn profile specifically for the target job role: "${targetJobRole}" (${careerLevel}).

Input Profile:
- Full Name: ${profile.fullName}
- Current Headline: ${profile.headline || 'None'}
- Current Summary: ${profile.about || 'None'}
- Top Skills: ${(profile.skills || []).slice(0, 15).join(', ')}
- Work History: ${JSON.stringify(
        (profile.experiences || []).slice(0, 4).map((e) => ({
          title: e.title,
          company: e.companyName,
          description: e.description?.slice(0, 300) || '',
        }))
      )}

Generate a ready-to-copy LinkedIn makeover adhering to these exact requirements:

1. HEADLINES (Strictly under 220 characters each):
- metricDriven: Headline highlighting measurable impact, target role, and top tech/tools.
- brandStory: Narrative headline showing passion, unique domain specialization, and mission.
- keywordDense: Recruiter-optimized headline packed with high-volume search keywords and titles separated by " | " or " • ".

2. ABOUT SECTION (Engaging, readable with line breaks, emojis used tastefully):
- executive: High-impact 3-4 paragraph summary with a magnetic opening hook, 3 bulleted career achievements, and a clear call-to-action (Under 2,500 characters).
- storyDriven: Narrative style exploring career evolution, problem-solving mindset, and professional philosophy.
- technicalProblemSolver: Direct, engineering-first summary emphasizing architecture, systems built, tech stack, and scalability.

3. EXPERIENCE BULLETS:
For up to 3 most recent roles, convert descriptions into 3-4 high-impact bullet points following Google's X-Y-Z formula: "Accomplished [X] as measured by [Y], by doing [Z]" using strong action verbs (Spearheaded, Architected, Accelerated, Reduced).

Respond ONLY with valid parseable JSON matching this schema:
{
  "headlines": {
    "metricDriven": "...",
    "brandStory": "...",
    "keywordDense": "..."
  },
  "about": {
    "executive": "...",
    "storyDriven": "...",
    "technicalProblemSolver": "..."
  },
  "experienceBullets": [
    {
      "roleTitle": "...",
      "company": "...",
      "enhancedBullets": ["...", "...", "..."]
    }
  ]
}`;

      const rawContent = await chatLinkedInJson({
        system: 'You respond only in strictly valid JSON format. Do not include markdown code block backticks.',
        user: prompt,
        temperature: 0.3,
      });

      if (rawContent) {
        const parsed = parseJsonFromLlmContent<{
          headlines: ProfileOptimizationMakeover['headlines'];
          about: ProfileOptimizationMakeover['about'];
          experienceBullets: ProfileOptimizationMakeover['experienceBullets'];
        }>(rawContent);

        if (parsed?.headlines && parsed.about) {
          return {
            headlines: {
              metricDriven: parsed.headlines.metricDriven || buildFallbackHeadlines(profile, targetJobRole).metricDriven,
              brandStory: parsed.headlines.brandStory || buildFallbackHeadlines(profile, targetJobRole).brandStory,
              keywordDense: parsed.headlines.keywordDense || buildFallbackHeadlines(profile, targetJobRole).keywordDense,
            },
            about: {
              executive: parsed.about.executive || buildFallbackAbout(profile, targetJobRole).executive,
              storyDriven: parsed.about.storyDriven || buildFallbackAbout(profile, targetJobRole).storyDriven,
              technicalProblemSolver: parsed.about.technicalProblemSolver || buildFallbackAbout(profile, targetJobRole).technicalProblemSolver,
            },
            experienceBullets: Array.isArray(parsed.experienceBullets) && parsed.experienceBullets.length > 0
              ? parsed.experienceBullets.map((eb: any, idx: number) => ({
                roleTitle: eb.roleTitle || profile.experiences[idx]?.title || 'Professional Role',
                company: eb.company || profile.experiences[idx]?.companyName || 'Company',
                original: profile.experiences[idx]?.description || undefined,
                enhancedBullets: Array.isArray(eb.enhancedBullets) ? eb.enhancedBullets : buildFallbackBullets(profile.experiences[idx]),
              }))
              : buildFallbackExperience(profile),
            seoKeywords: {
              targetRole: targetJobRole,
              presentKeywords,
              missingKeywords,
              recommendedToInclude: missingKeywords.slice(0, 10),
            },
            generatedAt: new Date().toISOString(),
          };
        }
      }
  } catch (err) {
    console.warn('[LinkedIn Optimizer] LLM generation error, using deterministic generator:', err);
  }

  // Deterministic Fallback Generator
  return {
    headlines: buildFallbackHeadlines(profile, targetJobRole),
    about: buildFallbackAbout(profile, targetJobRole),
    experienceBullets: buildFallbackExperience(profile),
    seoKeywords: {
      targetRole: targetJobRole,
      presentKeywords,
      missingKeywords,
      recommendedToInclude: missingKeywords.slice(0, 10),
    },
    generatedAt: new Date().toISOString(),
  };
}

function buildFallbackHeadlines(profile: NormalizedProfile, targetRole: string) {
  const topSkills = (profile.skills || []).slice(0, 3).join(' • ') || 'Full Stack Architecture • Cloud Systems';
  const company = profile.experiences[0]?.companyName ? ` @ ${profile.experiences[0]?.companyName}` : '';

  return {
    metricDriven: `${targetRole}${company} | Building High-Performance Systems with 99.9% Uptime | ${topSkills}`,
    brandStory: `${targetRole} passionate about turning complex ideas into scalable, user-centric software products | Continuous Learner & Problem Solver`,
    keywordDense: `${targetRole} | ${topSkills} | RESTful APIs • Agile • System Architecture • CI/CD`,
  };
}

function buildFallbackAbout(profile: NormalizedProfile, targetRole: string) {
  const skillsList = (profile.skills || []).slice(0, 8).join(', ') || 'Modern Web Technologies, Cloud Architecture, Scalable Databases';
  const name = profile.fullName || 'Professional';

  const executive = `I am a results-oriented ${targetRole} with a strong track record of engineering scalable, user-centric software solutions that drive measurable business outcomes.

Key Areas of Impact:
• Architecture & Development: Designing resilient architectures and clean, maintainable codebases.
• Performance & Scalability: Optimizing high-throughput services for high availability and low latency.
• Technical Leadership: Partnering with cross-functional teams to translate product requirements into robust tech delivery.

Core Tech Stack:
${skillsList}

Let's Connect:
Always interested in connecting with fellow engineers, founders, and teams tackling ambitious technical challenges. Drop a note or reach out directly!`;

  const storyDriven = `My journey as a ${targetRole} started with an innate curiosity about how technology transforms everyday human interactions. Over the years, that curiosity evolved into a dedicated career building reliable, production-grade applications.

I believe great engineering isn't just about writing code—it's about understanding real-world constraints, designing thoughtful system architectures, and delivering experiences that users love.

When I'm not shipping code, I'm exploring modern tooling, contributing to developer communities, and collaborating on high-impact projects.

Open to conversations around high-growth opportunities, innovative software products, and engineering culture.`;

  const technicalProblemSolver = `Senior technical contributor specializing in ${targetRole} initiatives. Focused on decoupling complex distributed systems, optimizing database pipelines, and automating CI/CD release cycles.

Technical Philosophy:
1. Simplicity over unnecessary complexity: clean abstractions and predictable state management.
2. Measurable reliability: automated testing, observability, and proactive monitoring.
3. Rapid iterative execution: bridging product roadmaps with production-tested engineering.

Featured Capabilities:
• System Design: Event-driven workflows, microservices, and high-concurrency architectures.
• Technologies: ${skillsList}.

Reach out if your team needs high-velocity engineering combined with architectural rigor.`;

  return { executive, storyDriven, technicalProblemSolver };
}

function buildFallbackBullets(exp?: NormalizedProfile['experiences'][0]): string[] {
  if (!exp) return ['Architected and shipped key core modules, enhancing application performance by 25%.'];
  return [
    `Architected and deployed end-to-end features for ${exp.title || 'core applications'}, improving reliability and user satisfaction.`,
    `Collaborated with cross-functional product and design teams to deliver high-priority deliverables 2 weeks ahead of scheduled roadmap.`,
    `Refactored legacy codebases and optimized database query execution times by 30%, significantly reducing latency.`,
  ];
}

function buildFallbackExperience(profile: NormalizedProfile) {
  if (!profile.experiences || profile.experiences.length === 0) {
    return [
      {
        roleTitle: 'Software Engineer',
        company: 'Technology Solutions',
        enhancedBullets: [
          'Engineered full-stack responsive web applications utilizing modern frameworks, serving thousands of active users.',
          'Spearheaded automated testing and CI/CD pipelines, increasing deployment frequency by 40%.',
          'Collaborated closely with engineering leadership to drive code quality through rigorous peer reviews.',
        ],
      },
    ];
  }

  return profile.experiences.slice(0, 3).map((exp) => ({
    roleTitle: exp.title,
    company: exp.companyName,
    original: exp.description || undefined,
    enhancedBullets: buildFallbackBullets(exp),
  }));
}
