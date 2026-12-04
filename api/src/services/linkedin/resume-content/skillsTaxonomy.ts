export interface SkillCategoryDefinition {
  category: string;
  skills: Array<{ name: string; aliases?: string[]; regex?: RegExp }>;
}

export const SKILL_CANONICAL_MAP: Record<string, string> = {
  // Frontend
  react: "React.js",
  "react.js": "React.js",
  reactjs: "React.js",
  "next.js": "Next.js",
  nextjs: "Next.js",
  vue: "Vue.js",
  "vue.js": "Vue.js",
  nuxt: "Nuxt.js",
  "nuxt.js": "Nuxt.js",
  tailwind: "Tailwind CSS",
  "tailwind css": "Tailwind CSS",
  redux: "Redux Toolkit",
  "redux toolkit": "Redux Toolkit",
  html: "HTML5",
  html5: "HTML5",
  css: "CSS3",
  css3: "CSS3",
  mui: "Material UI",
  "material ui": "Material UI",

  // Backend & Databases
  node: "Node.js",
  "node.js": "Node.js",
  nodejs: "Node.js",
  express: "Express.js",
  "express.js": "Express.js",
  nest: "NestJS",
  "nest.js": "NestJS",
  nestjs: "NestJS",
  postgres: "PostgreSQL",
  postgresql: "PostgreSQL",
  "rest api": "RESTful APIs",
  "restful api": "RESTful APIs",
  "restful apis": "RESTful APIs",

  // Cloud & DevOps
  aws: "AWS",
  "amazon web services": "AWS",
  gcp: "GCP",
  "google cloud platform": "GCP",
  azure: "Microsoft Azure",
  "microsoft azure": "Microsoft Azure",
  k8s: "Kubernetes",
  kubernetes: "Kubernetes",

  // Languages & Domains
  golang: "Go",
  go: "Go",
  ai: "Artificial Intelligence",
  "artificial intelligence": "Artificial Intelligence",
};

export const canonicalizeSkill = (raw: string): string => {
  const lower = raw.trim().toLowerCase();
  return SKILL_CANONICAL_MAP[lower] || raw.trim();
};

export const deduplicateSkillList = (skills: string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const s of skills) {
    if (!s || !s.trim()) continue;
    const canonical = canonicalizeSkill(s);
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(canonical);
    }
  }

  return result;
};

export const SKILLS_TAXONOMY: Record<string, string[]> = {
  languages: [
    "JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "C", "Go", "Golang",
    "Rust", "Ruby", "PHP", "Swift", "Kotlin", "Dart", "Scala", "R", "SQL", "HTML5",
    "HTML", "CSS3", "CSS", "Bash", "Shell", "PowerShell", "Perl", "Haskell", "Elixir"
  ],
  frontend: [
    "React.js", "React", "React Native", "Next.js", "NextJS", "Vue.js", "Vue", "Nuxt.js",
    "Angular", "Svelte", "Redux Toolkit", "Redux", "Zustand", "Tailwind CSS", "Tailwind",
    "Bootstrap", "Material UI", "MUI", "Chakra UI", "Sass", "SCSS", "Webpack", "Vite",
    "GraphQL", "RESTful APIs", "REST API", "WebSocket", "Responsive Design", "Web Accessibility", "WCAG"
  ],
  backendAndDatabases: [
    "Node.js", "NodeJS", "Express.js", "Express", "NestJS", "Nest.js", "FastAPI", "Django",
    "Flask", "Spring", "Spring Boot", "Ruby on Rails", "ASP.NET", ".NET Core", "Laravel",
    "PostgreSQL", "Postgres", "MySQL", "MongoDB", "Redis", "SQLite", "DynamoDB", "Cassandra",
    "Elasticsearch", "Prisma", "Drizzle ORM", "TypeORM", "Sequelize", "Mongoose", "Kafka",
    "RabbitMQ", "Microservices", "RESTful APIs", "gRPC"
  ],
  cloudAndDevOps: [
    "Amazon Web Services", "AWS", "Google Cloud Platform", "GCP", "Microsoft Azure", "Azure",
    "Docker", "Kubernetes", "K8s", "Terraform", "CI/CD", "GitHub Actions", "GitLab CI",
    "Jenkins", "Ansible", "Linux", "Ubuntu", "Nginx", "Serverless", "Cloudflare",
    "Prometheus", "Grafana", "Datadog"
  ],
  toolsAndPlatforms: [
    "Git", "GitHub", "GitLab", "Bitbucket", "Jira", "Confluence", "Postman", "Swagger",
    "Figma", "VS Code", "Vim", "Jest", "Mocha", "Cypress", "Playwright",
    "ESLint", "Prettier", "npm", "yarn", "pnpm"
  ],
  softSkills: [
    "Agile", "Scrum", "Team Leadership", "Cross-functional Collaboration", "Project Management",
    "Problem Solving", "Critical Thinking", "Mentoring", "Code Review", "Communication",
    "System Design", "Architecture Design"
  ],
  domainSpecialties: [
    "Machine Learning", "Deep Learning", "Artificial Intelligence", "AI", "NLP", "LLM",
    "Computer Vision", "Data Analysis", "Data Science", "Cybersecurity", "Blockchain",
    "DevSecOps", "SEO", "ETL", "Data Pipelines"
  ],
};
