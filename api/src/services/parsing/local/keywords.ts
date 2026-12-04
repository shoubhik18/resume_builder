export type SectionKind =
  | "contact"
  | "summary"
  | "experience"
  | "internships"
  | "projects"
  | "education"
  | "skills"
  | "certifications"
  | "achievements"
  | "languages"
  | "custom";

const Q = "(?:key|technical|core|professional|work|academic|personal|relevant|major|notable|selected|other|additional|industry|career|internship)";

export const SECTION_PATTERNS: { kind: SectionKind; re: RegExp }[] = [
  { kind: "summary", re: new RegExp(`^(?:${Q}\\s+)?(?:summary|profile|objective|career objective|about me|about|professional profile|career summary|executive summary|overview|profile summary)$`) },
  { kind: "internships", re: /^(?:internships?|internship experience|internship details|industrial training|trainings? and internships?|internships? and trainings?)$/ },
  { kind: "experience", re: new RegExp(`^(?:${Q}\\s+)?(?:experience|experiences|work experience|work history|employment|employment history|employment details|professional experience|career history|experience details|relevant experience|job experience|work experience and internships)$`) },
  { kind: "projects", re: new RegExp(`^(?:${Q}\\s+)?(?:projects?|project experience|project details|academic projects|personal projects|projects undertaken|major projects|mini projects|key projects|client projects)$`) },
  { kind: "education", re: new RegExp(`^(?:${Q}\\s+)?(?:education|educational background|education details|educational details|academic details|academic background|academic qualifications?|educational qualifications?|qualifications?|scholastic profile|academics)$`) },
  { kind: "skills", re: new RegExp(`^(?:${Q}\\s+)?(?:skills?|skill set|skillset|technical skills|key skills|core skills|core competencies|competencies|technologies|tech stack|tools and technologies|technical proficiency|it skills|areas of expertise|expertise|strengths)$`) },
  { kind: "certifications", re: /^(?:certifications?|certificates?|licenses? (?:and|&) certifications?|certifications? (?:and|&) (?:courses|trainings?|licenses?)|courses? (?:and|&) certifications?|online courses|courses|trainings?|professional certifications?)$/ },
  { kind: "achievements", re: /^(?:achievements?|key achievements|accomplishments|awards?|honou?rs?|awards? (?:and|&) (?:achievements?|honou?rs?|recognitions?)|honou?rs? (?:and|&) awards?|recognitions?|achievements? (?:and|&) awards?)$/ },
  { kind: "languages", re: /^(?:languages?|languages known|language proficiency|linguistic proficiency)$/ },
  { kind: "custom", re: /^(?:extra[\s-]?curricular(?: activities)?|co[\s-]?curricular(?: activities)?|activities|hobbies|interests|hobbies (?:and|&) interests|declaration|personal details|personal information|additional information|references|publications|research|volunteer(?:ing)?(?: experience)?|leadership(?: experience)?|positions? of responsibility|conferences|patents|workshops|seminars)$/ },
];

export function normalizeHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[:：]\s*$/, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADING_WORDS = [
  "professional", "summary", "profile", "objective", "career", "about", "me", "work", "experience", "experiences",
  "employment", "history", "internship", "internships", "projects", "project", "academic", "personal", "key", "technical",
  "skills", "skill", "core", "competencies", "education", "educational", "qualifications", "qualification", "details",
  "certifications", "certification", "certificates", "courses", "achievements", "awards", "honors", "languages",
  "interests", "hobbies", "declaration", "publications", "information", "additional", "extra", "curricular",
  "activities", "and", "relevant", "selected", "other", "tools", "technologies", "strengths", "learning", "background",
];

/** "P RO F E S S I O N A L  S U M M A RY" → "professional summary", using the heading vocabulary. */
function resegment(collapsed: string): string | null {
  const best: (string[] | null)[] = new Array(collapsed.length + 1).fill(null);
  best[0] = [];
  for (let i = 0; i < collapsed.length; i++) {
    if (!best[i]) continue;
    for (const w of HEADING_WORDS) {
      if (collapsed.startsWith(w, i) && (!best[i + w.length] || best[i + w.length]!.length > best[i]!.length + 1)) {
        best[i + w.length] = [...best[i]!, w];
      }
    }
  }
  return best[collapsed.length]?.join(" ") ?? null;
}

function matchNormalized(n: string): SectionKind | null {
  for (const { kind, re } of SECTION_PATTERNS) if (re.test(n)) return kind;
  return null;
}

export function matchSectionKeyword(text: string): SectionKind | null {
  let n = normalizeHeading(text);
  if (!n) return null;
  const tokens = n.split(" ");
  if (tokens.length >= 4 && tokens.join("").length / tokens.length <= 2.5) {
    const words = resegment(tokens.join(""));
    if (!words) return null;
    n = words;
  }
  if (n.split(" ").length > 6) return null;
  const direct = matchNormalized(n);
  if (direct) return direct;
  const lead = n.split(" and ")[0].trim();
  return lead !== n && lead.split(" ").length <= 3 ? matchNormalized(lead) : null;
}

export const ROLE_RE =
  /\b(engineer|developer|intern|internship|manager|analyst|consultant|lead|designer|architect|scientist|associate|specialist|administrator|officer|executive|trainee|apprentice|head|director|coordinator|programmer|tester|researcher|assistant|representative|technician|supervisor|founder|co-founder|cto|ceo|vp|president|accountant|advisor|strategist|writer|editor|teacher|lecturer|professor|tutor|sde|swe|devops|sre|qa|member|volunteer|freelancer|contractor|partner|owner|operator|agent|clerk|nurse|doctor|pharmacist)\b/i;

export const COMPANY_RE =
  /\b(pvt\.?|private|ltd\.?|limited|llp|llc|inc\.?|corp\.?|corporation|company|co\.|technologies|technology|tech|solutions|systems|services|software|labs?|consulting|consultancy|group|industries|enterprises|infotech|infosys|tcs|wipro|accenture|cognizant|capgemini|deloitte|global|international|ventures|studios?|networks|digital|analytics|bank|hospital|foundation|university|institute)\b/i;

const LONG_DEGREE_RE =
  /\b(bachelor(?:'s)?|master(?:'s)?|ph\.?d|doctorate|b\.?\s*tech|m\.?\s*tech|b\.?\s*sc|m\.?\s*sc|mba|m\.b\.a|bca|mca|b\.?\s*com|m\.?\s*com|associate(?:'s)? degree|diploma|intermediate|higher secondary|senior secondary|secondary school|high school|ssc|hsc|cbse|icse|10th|12th|class x|class xii|pgdm|b\.?\s*pharm|m\.?\s*pharm|mbbs|llb)\b/i;
const SHORT_DEGREE_RE = /(?:^|[\s,(|])(B\.?E\.?|M\.?E\.?|B\.?A\.?|M\.?A\.?|B\.?S\.?|M\.?S\.?|BE|ME|BS|MS)(?=$|[\s,)|])/;

export const DEGREE_RE = { test: (s: string) => LONG_DEGREE_RE.test(s) || SHORT_DEGREE_RE.test(s) };

export const INSTITUTION_RE = /\b(universit(?:y|ies)|colleges?|institutes?|schools?|academy|polytechnic|vidyalaya|iit|nit|iiit|bits|vit)\b/i;

export const TECH_LABEL_RE = /^\s*(?:tech(?:nology|nologies)?(?:\s+stack|\s+used)?|stack|tools?(?:\s+used)?(?:\s+and\s+technologies)?|built\s+with|environment)\s*[:\-–]\s*/i;

export const ACTION_VERB_RE =
  /^(?:built|led|developed|designed|implemented|created|wrote|shipped|managed|improved|reduced|increased|optimized|optimised|automated|delivered|launched|owned|drove|worked|collaborated|integrated|migrated|maintained|deployed|configured|handled|supported|analyzed|analysed|conducted|coordinated|established|executed|achieved|architected|engineered|enhanced|refactored|resolved|streamlined|trained|mentored|oversaw|spearheaded|initiated|prepared|performed|participated|contributed|assisted|researched|tested|monitored|documented|presented|organized|organised|planned|partnered|negotiated|generated|secured|won|earned|received|completed|served|responsible|utilized|utilised|used|leveraged|ensured|identified|facilitated|provided|set up|setup|scaled|cut|saved|added|converted|transformed|introduced|wrote|reviewed|debugged|fixed|modernized|revamped|consolidated|simplified|accelerated|boosted|grew|expanded|crafted|produced|built-in|building|developing|designing|implementing|creating|managing|working|leading)\b/i;

export const INDIA_CITY_RE =
  /\b(hyderabad|bengaluru|bangalore|pune|mumbai|chennai|delhi|new delhi|noida|gurgaon|gurugram|kolkata|ahmedabad|jaipur|kochi|indore|visakhapatnam|vizag|vijayawada|coimbatore|nagpur|lucknow|chandigarh|bhubaneswar|thiruvananthapuram|trivandrum|mysore|mysuru|surat|vadodara|india|remote)\b/i;
