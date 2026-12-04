import { BuilderResume, CanonicalResume, CurrentUserProfile } from '@/types/resume';

const RESUME_PREFIX = 'resume-builder:';
const PARSED_PREFIX = 'resume-parsed:';
const SAVED_JOBS_KEY = 'resume-enhance:saved-jobs';
const USER_PROFILE_KEY = 'resume-enhance:user-profile';

export const SAMPLE_BUILDER_RESUME: BuilderResume = {
  id: 'resume-demo-1',
  title: 'Senior Full Stack Engineer Resume',
  templateId: 'ms-word',
  createdAt: Date.now() - 86400000 * 3,
  updatedAt: Date.now() - 3600000 * 2,
  sourceType: 'built',
  theme: {
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 14,
    lineHeight: 1.45,
    primaryColor: '#0284c7',
    sectionSpacing: 16,
    margin: 36
  },
  sectionOrder: [
    'personal',
    'summary',
    'experience',
    'education',
    'projects',
    'skills',
    'certifications',
    'languages',
    'achievements',
    'interests',
    'references'
  ],
  hiddenSections: [],
  personal: {
    fullName: 'Ralph Edwards',
    jobTitle: 'Senior Full-Stack & Cloud Engineer',
    email: 'ralph.edwards@enterprise.io',
    phone: '+1 (415) 892-4412',
    location: 'San Francisco, CA',
    website: 'https://ralphtech.dev',
    linkedin: 'linkedin.com/in/ralphedwards',
    github: 'github.com/ralphedwards'
  },
  summary: 'Senior Software Engineer with 7+ years of experience architecting distributed cloud applications, real-time data pipelines, and responsive enterprise web interfaces. Spearheaded microservice transitions resulting in 42% latency reduction and scaled multi-tenant systems serving over 2.4M monthly active users.',
  experience: [
    {
      id: 'exp-1',
      jobTitle: 'Lead Software Architect',
      company: 'Acme Cloud Platform',
      location: 'San Francisco, CA',
      startDate: '2022-03',
      endDate: 'Present',
      isCurrent: true,
      description: 'Directed core platform engineering team of 9 engineers across infrastructure scaling and developer tooling initiatives.',
      bullets: [
        'Architected real-time WebSocket event ingestion pipeline processing 45,000 req/sec with 99.99% uptime SLA.',
        'Engineered automated CI/CD deployment pipelines on AWS Kubernetes (EKS), cutting release lead time from 4 days to 28 minutes.',
        'Mentored 6 junior/mid-level engineers and established weekly architecture RFC review standards.'
      ]
    },
    {
      id: 'exp-2',
      jobTitle: 'Senior Full-Stack Developer',
      company: 'Horizon Financial Systems',
      location: 'New York, NY',
      startDate: '2019-06',
      endDate: '2022-02',
      isCurrent: false,
      description: 'Built high-throughput payment reconciliation systems and customer transaction analytics dashboards.',
      bullets: [
        'Redesigned ledger calculation service in Node.js and PostgreSQL, slashing query response times by 68%.',
        'Implemented PCI-DSS compliant tokenization module securing over $18M in daily transactional throughput.',
        'Collaborated closely with product designers to build accessible React component design system with 100% WCAG AA compliance.'
      ]
    }
  ],
  education: [
    {
      id: 'edu-1',
      institution: 'University of California, Berkeley',
      degree: 'B.S. in Computer Science',
      fieldOfStudy: 'Computer Science & Software Systems',
      startDate: '2015-08',
      endDate: '2019-05',
      isCurrent: false,
      details: 'GPA: 3.84/4.0 · Dean’s Honors List · Coursework: Distributed Systems, Database Internals, Algorithms'
    }
  ],
  projects: [
    {
      id: 'proj-1',
      title: 'KubePulse - Cluster Telemetry Analyzer',
      role: 'Creator & Maintainer',
      link: 'https://github.com/ralphedwards/kubepulse',
      startDate: '2023-01',
      endDate: 'Present',
      isOngoing: true,
      description: 'Open-source Kubernetes monitoring daemon delivering lightweight memory profiling and resource alerts with zero overhead.',
      technologies: ['Go', 'Kubernetes', 'Prometheus', 'React', 'TypeScript']
    },
    {
      id: 'proj-2',
      title: 'OmniStream Data Grid',
      role: 'Lead Architect',
      link: 'https://github.com/ralphedwards/omnistream',
      startDate: '2022-08',
      endDate: '2023-04',
      isOngoing: false,
      description: 'High-density virtualized data grid component capable of smooth 60fps scrolling over 500k records.',
      technologies: ['TypeScript', 'WebGL', 'Tailwind CSS', 'Web Workers']
    }
  ],
  skills: [
    {
      id: 'grp-1',
      name: 'Languages & Core',
      skills: ['TypeScript', 'JavaScript (ESNext)', 'Python', 'Go', 'SQL']
    },
    {
      id: 'grp-2',
      name: 'Frontend Frameworks',
      skills: ['React 19', 'Next.js', 'Tailwind CSS', 'Redux Toolkit', 'Motion', 'Vite']
    },
    {
      id: 'grp-3',
      name: 'Backend & Cloud',
      skills: ['Node.js', 'Express', 'PostgreSQL', 'Redis', 'AWS EKS', 'Docker', 'GraphQL']
    },
    {
      id: 'grp-4',
      name: 'Architecture & DevOps',
      skills: ['Microservices', 'CI/CD Pipelines', 'System Design', 'Terraform', 'RESTful APIs']
    }
  ],
  certifications: [
    {
      id: 'cert-1',
      name: 'AWS Certified Solutions Architect – Professional',
      issuer: 'Amazon Web Services',
      date: '2023-04',
      link: 'https://aws.amazon.com/verification'
    },
    {
      id: 'cert-2',
      name: 'Certified Kubernetes Administrator (CKA)',
      issuer: 'Cloud Native Computing Foundation (CNCF)',
      date: '2022-10',
      link: 'https://cncf.io/certification'
    }
  ],
  languages: [
    { id: 'lang-1', language: 'English', proficiency: 'Native' },
    { id: 'lang-2', language: 'Spanish', proficiency: 'Professional' }
  ],
  achievements: [
    {
      id: 'ach-1',
      title: 'Company Outstanding Engineering Impact Award',
      date: '2023',
      description: 'Recognized by VP of Engineering for stabilizing production cluster during Black Friday peak traffic.'
    }
  ],
  interests: 'Cloud Native Tooling, Distributed Systems Research, Marathon Training, Chess',
  references: []
};

export const BLANK_BUILDER_RESUME: BuilderResume = {
  id: 'resume-new-blank',
  title: 'Untitled Resume',
  templateId: 'modern',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  sourceType: 'built',
  theme: {
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 14,
    lineHeight: 1.45,
    primaryColor: '#0284C7',
    sectionSpacing: 16,
    margin: 36
  },
  sectionOrder: [
    'personal',
    'summary',
    'experience',
    'education',
    'projects',
    'skills',
    'certifications',
    'languages',
    'achievements',
    'interests',
    'references'
  ],
  hiddenSections: [],
  personal: {
    fullName: '',
    jobTitle: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    linkedin: '',
    github: ''
  },
  summary: '',
  experience: [],
  education: [],
  projects: [],
  skills: [
    {
      id: 'skill-grp-1',
      name: 'Technical Skills',
      skills: []
    }
  ],
  certifications: [],
  languages: [],
  achievements: [],
  interests: '',
  references: []
};

export function createBlankResume(title: string = 'Untitled Resume', templateId: string = 'modern'): BuilderResume {
  // Local-only drafts must not invent resume ids — backend create returns a UUID.
  const resume: BuilderResume = {
    ...JSON.parse(JSON.stringify(BLANK_BUILDER_RESUME)),
    id: '',
    title,
    templateId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    sourceType: 'built',
  };
  return resume;
}

export const SAMPLE_CANONICAL_RESUME: CanonicalResume = {
  personal: {
    fullName: 'Elena Rostova',
    firstName: 'Elena',
    lastName: 'Rostova',
    jobTitle: 'Senior Machine Learning & Backend Engineer',
    email: 'elena.rostova@cloudscale.ai',
    phone: '+1 (650) 441-9230',
    location: { city: 'Palo Alto', state: 'CA', country: 'United States' },
    linkedIn: 'linkedin.com/in/elenarostova',
    github: 'github.com/erostova',
    portfolio: 'https://elena-ai.dev',
    website: 'https://elena-ai.dev',
    leetcode: 'leetcode.com/erostova',
    hackerrank: 'hackerrank.com/erostova'
  },
  summary: 'Accomplished Machine Learning Systems Engineer with 6+ years specializing in high-throughput inference optimization, LLM fine-tuning pipelines, and distributed vector retrieval architectures. Proven track record reducing inference serving costs by 45% while decreasing P99 latency to under 38ms.',
  skills: {
    languages: ['Python', 'TypeScript', 'C++', 'SQL'],
    frontend: ['React', 'Next.js', 'Tailwind CSS'],
    backend: ['FastAPI', 'Node.js', 'gRPC', 'PostgreSQL', 'Redis'],
    database: ['PostgreSQL', 'pgvector', 'ClickHouse', 'Qdrant'],
    cloud: ['AWS (SageMaker, ECS, S3)', 'GCP Vertex AI'],
    devops: ['Docker', 'Kubernetes', 'GitHub Actions', 'Terraform'],
    testing: ['PyTest', 'Jest', 'Locust Load Testing'],
    ai: ['PyTorch', 'Hugging Face Transformers', 'vLLM', 'LangChain', 'LoRA / QLoRA'],
    operatingSystems: ['Linux (Ubuntu, Alpine)', 'macOS'],
    mobile: ['Cross-platform API integration'],
    tools: ['Git', 'WandB', 'Prometheus', 'Grafana'],
    softSkills: ['Cross-functional Leadership', 'Technical Mentorship', 'System Architecture Design'],
    miscellaneous: ['Vector Search Optimization', 'Model Quantization (FP8, INT4)']
  },
  experience: [
    {
      id: 'c-exp-1',
      company: 'NeuralPulse Technologies',
      jobTitle: 'Staff ML Infrastructure Engineer',
      employmentType: 'Full-time',
      location: { city: 'Palo Alto', state: 'CA', country: 'USA' },
      startDate: '2023-02',
      endDate: 'Present',
      isCurrent: true,
      description: 'Leading the LLM inference platforms team supporting over 80 enterprise customer integrations.',
      responsibilities: [
        'Architected vLLM-backed inference cluster running across 64 NVIDIA H100 GPUs with automated dynamic batching.',
        'Designed semantic retrieval pipeline integrating pgvector and hybrid keyword search delivering sub-40ms P99 responses.',
        'Established model regression testing framework measuring perplexity and output alignment benchmarks.'
      ],
      achievements: [
        'Reduced GPU infrastructure costs by $340,000 annually through dynamic prompt caching and quantization.',
        'Scaled platform serving capacity by 4.2x to handle 12,000 requests per minute during major customer rollouts.'
      ],
      technologies: ['Python', 'PyTorch', 'vLLM', 'Docker', 'Kubernetes', 'pgvector'],
      domain: ['Machine Learning Systems', 'Enterprise Search']
    },
    {
      id: 'c-exp-2',
      company: 'Apex Data Labs',
      jobTitle: 'Senior Backend Engineer',
      employmentType: 'Full-time',
      location: { city: 'San Francisco', state: 'CA', country: 'USA' },
      startDate: '2020-01',
      endDate: '2023-01',
      isCurrent: false,
      description: 'Constructed distributed data ingestion engines and REST/gRPC backend microservices for enterprise analytics.',
      responsibilities: [
        'Engineered event streaming platform ingesting 2.1 billion telemetry records daily into ClickHouse.',
        'Developed fault-tolerant data pipelines with Apache Kafka and Redis caching layers.'
      ],
      achievements: [
        'Improved analytical query execution speed by 74% via partition indexing and query plan restructuring.',
        'Zero production downtime recorded across 3 consecutive years of platform growth.'
      ],
      technologies: ['Python', 'FastAPI', 'Kafka', 'ClickHouse', 'PostgreSQL', 'AWS'],
      domain: ['Distributed Systems', 'Data Engineering']
    }
  ],
  education: [
    {
      id: 'c-edu-1',
      institution: 'Stanford University',
      degree: 'M.S. in Computer Science (Artificial Intelligence Track)',
      fieldOfStudy: 'Artificial Intelligence & Machine Learning',
      educationLevel: 'Master',
      startDate: '2017-09',
      endDate: '2019-06',
      isCurrentlyStudying: false,
      grade: { value: '3.92', type: 'GPA', maxValue: 4.0 },
      location: { city: 'Stanford', state: 'CA', country: 'USA' },
      achievements: ['Graduate Research Fellowship in Statistical Machine Learning', 'Published 2 workshop papers on neural quantization'],
      coursework: ['Deep Learning', 'Distributed Algorithms', 'Natural Language Processing']
    }
  ],
  projects: [
    {
      id: 'c-proj-1',
      title: 'FastVector-Index',
      description: 'Ultra-fast HNSW vector index implementation in C++ with Python bindings optimized for SIMD AVX-512 architectures.',
      role: 'Lead Developer',
      startDate: '2023-06',
      isOngoing: true,
      technologies: ['C++', 'Python', 'AVX-512', 'CMake'],
      domain: ['Vector Databases', 'Performance Optimization'],
      responsibilities: ['Engineered core indexing algorithm and memory-mapped file persistence.'],
      achievements: ['Achieved 2.8x faster recall throughput compared to standard baseline libraries.'],
      githubUrl: 'https://github.com/erostova/fastvector-index'
    }
  ],
  certifications: [
    {
      id: 'c-cert-1',
      name: 'Google Cloud Certified Professional Cloud Architect',
      issuingOrganization: 'Google Cloud',
      issueDate: '2022-05',
      expiryDate: '2025-05',
      credentialId: 'GCP-PCA-94021',
      credentialUrl: 'https://cloud.google.com/certification',
      skills: ['GCP', 'Architecture', 'Cloud Infrastructure']
    }
  ],
  achievements: [
    {
      id: 'c-ach-1',
      title: 'Open Source Community Contributor of the Year',
      date: '2023',
      organization: 'Cloud Native Computing Foundation',
      description: 'Awarded for significant upstream contributions to container telemetry instrumentation.'
    }
  ],
  languages: [
    { id: 'c-lang-1', language: 'English', proficiency: 'Fluent' },
    { id: 'c-lang-2', language: 'French', proficiency: 'Professional' }
  ],
  metadata: {
    parserVersion: 'v2.4-canonical',
    extractedAt: new Date().toISOString(),
    sourceFileName: 'Elena_Rostova_Resume_2026.pdf'
  }
};

/**
 * Safe client-side check for SSR/Prerendering environments
 */
const isClient = (): boolean => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

/**
 * Storage functions for Builder Resumes (localStorage)
 */
export function emptyBuilderResume(templateId = 'classic'): BuilderResume {
  return {
    id: '',
    title: '',
    templateId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    theme: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 14,
      lineHeight: 1.45,
      primaryColor: '#0284c7',
      sectionSpacing: 16,
      margin: 36,
    },
    sectionOrder: ['personal', 'summary', 'experience', 'education', 'projects', 'skills'],
    hiddenSections: [],
    personal: { fullName: '', jobTitle: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '' },
    summary: '',
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    languages: [],
    achievements: [],
    interests: '',
    references: [],
  };
}

export function listBuilderResumes(): BuilderResume[] {
  if (!isClient()) {
    return [];
  }
  const resumes: BuilderResume[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(RESUME_PREFIX)) {
        const raw = localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.id) {
              resumes.push(parsed);
            }
          } catch (e) {
            console.error('Error parsing resume from localStorage', e);
          }
        }
      }
    }
  } catch (err) {
    console.error('Error reading localStorage', err);
  }

  // Sort descending by updatedAt
  return resumes.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getBuilderResume(id: string): BuilderResume | null {
  if (!isClient()) {
    return null;
  }
  try {
    const raw = localStorage.getItem(`${RESUME_PREFIX}${id}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error(`Error loading resume ${id}`, err);
  }
  return null;
}

export function saveBuilderResume(resume: BuilderResume): void {
  if (!isClient()) return;
  try {
    const updated = {
      ...resume,
      updatedAt: Date.now()
    };
    localStorage.setItem(`${RESUME_PREFIX}${resume.id}`, JSON.stringify(updated));
  } catch (err) {
    console.error('Error saving resume to localStorage', err);
  }
}

export function deleteBuilderResume(id: string): boolean {
  if (!isClient()) return false;
  try {
    localStorage.removeItem(`${RESUME_PREFIX}${id}`);
    return true;
  } catch (err) {
    console.error(`Error deleting resume ${id}`, err);
    return false;
  }
}

export function duplicateBuilderResume(sourceId: string): BuilderResume | null {
  const source = getBuilderResume(sourceId);
  if (!source) return null;

  const newId = `resume-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const duplicate: BuilderResume = {
    ...JSON.parse(JSON.stringify(source)),
    id: newId,
    title: `${source.title} (Copy)`,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  saveBuilderResume(duplicate);
  return duplicate;
}

/**
 * Parsed Canonical Resumes Storage
 */
export function saveParsedResume(id: string, resume: CanonicalResume): void {
  if (!isClient()) return;
  try {
    localStorage.setItem(`${PARSED_PREFIX}${id}`, JSON.stringify(resume));
  } catch (err) {
    console.error('Error storing parsed resume', err);
  }
}

export function getParsedResume(id: string): CanonicalResume | null {
  if (!isClient()) {
    return null;
  }
  try {
    const raw = localStorage.getItem(`${PARSED_PREFIX}${id}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error(`Error fetching parsed resume ${id}`, err);
  }
  return null;
}

/**
 * Saved / Bookmarked Jobs Storage
 */
export function getSavedJobIds(): string[] {
  if (!isClient()) return [];
  try {
    const raw = localStorage.getItem(SAVED_JOBS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function toggleSavedJobId(jobId: string): boolean {
  if (!isClient()) return false;
  try {
    const current = getSavedJobIds();
    let updated: string[];
    let isSaved = false;
    if (current.includes(jobId)) {
      updated = current.filter(id => id !== jobId);
      isSaved = false;
    } else {
      updated = [...current, jobId];
      isSaved = true;
    }
    localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(updated));
    return isSaved;
  } catch {
    return false;
  }
}

export const DEFAULT_USER_PROFILE: CurrentUserProfile = {
  id: 'guest',
  clerkUserId: 'guest',
  email: '',
  firstName: '',
  lastName: '',
  imageUrl: null,
  role: 'USER'
};

/**
 * User Profile & Role Storage
 */
export function getUserProfile(): CurrentUserProfile | null {
  if (isClient()) {
    try {
      const raw = localStorage.getItem(USER_PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.email && parsed.id !== 'guest') {
          return parsed;
        }
      }
    } catch {
      // fallback
    }
  }

  return null;
}

export function clearUserProfile(): void {
  if (!isClient()) return;
  try {
    localStorage.removeItem(USER_PROFILE_KEY);
  } catch {
    // ignore
  }
}

export function setUserProfile(profile: CurrentUserProfile): void {
  if (!isClient()) return;
  try {
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
  } catch (err) {
    console.error('Error saving user profile', err);
  }
}
