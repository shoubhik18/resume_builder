/**
 * Resume Document Validator
 *
 * Analyzes raw extracted text from an uploaded document (PDF/DOCX) to determine
 * whether it is genuinely a resume/CV or an unrelated document (e.g. invoice,
 * bank statement, legal contract, academic research paper, course certificate, tax form).
 *
 * If the document is NOT a resume, fails fast with actionable error messaging:
 * "Cannot analyze: The uploaded file does not appear to be a resume. Please upload a correct resume PDF."
 */

export type DetectedDocumentType =
  | "resume"
  | "invoice"
  | "bank_statement"
  | "contract"
  | "academic_paper"
  | "certificate"
  | "medical_report"
  | "tax_form"
  | "general_document"
  | "empty";

export interface DocumentValidationResult {
  isResume: boolean;
  confidence: number; // 0 to 100
  detectedDocType: DetectedDocumentType;
  reason: string;
  detectedSections: string[];
  hasContactInfo: boolean;
  negativeIndicators: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// NEGATIVE PATTERNS (Strong archetypes of documents that are NOT resumes)
// ─────────────────────────────────────────────────────────────────────────────

interface ArchetypeRule {
  type: DetectedDocumentType;
  label: string;
  patterns: RegExp[];
  threshold: number;
}

const NON_RESUME_ARCHETYPES: ArchetypeRule[] = [
  {
    type: "invoice",
    label: "invoice or bill",
    patterns: [
      /\b(?:tax\s+invoice|commercial\s+invoice|proforma\s+invoice|sales\s+invoice)\b/i,
      /\b(?:invoice\s+(?:number|no\.?|#|date|id|total|summary))\b/i,
      /\b(?:bill\s+to|sold\s+to|ship\s+to|remit\s+to|vendor\s+name)\b/i,
      /\b(?:amount\s+due|balance\s+due|total\s+due|subtotal|sub-total|net\s+amount)\b/i,
      /\b(?:payment\s+(?:terms|method|status|due)|due\s+date)\b/i,
      /\b(?:purchase\s+order|po\s+(?:number|no\.?|#))\b/i,
      /\b(?:unit\s+price|line\s+total|vat\s+amount|gst\s+(?:rate|number|id|amount))\b/i,
    ],
    threshold: 2,
  },
  {
    type: "bank_statement",
    label: "bank or financial statement",
    patterns: [
      /\b(?:bank\s+statement|account\s+statement|statement\s+of\s+account|e-statement)\b/i,
      /\b(?:opening\s+balance|closing\s+balance|available\s+balance|ledger\s+balance)\b/i,
      /\b(?:transaction\s+(?:history|details|description)|debit\s+amount|credit\s+amount)\b/i,
      /\b(?:account\s+(?:number|no\.?)\s*[:#]\s*[\dX*]+|ifsc\s+code|iban\b|swift\s+code)\b/i,
      /\b(?:credit\s+card\s+statement|card\s+ending\s+in\s+\d{4}|minimum\s+payment\s+due)\b/i,
      /\b(?:withdrawal|deposit\s+slip|cheque\s+no|clearing\s+date)\b/i,
    ],
    threshold: 2,
  },
  {
    type: "contract",
    label: "legal contract or agreement",
    patterns: [
      /\b(?:non-disclosure\s+agreement|mutual\s+nda|confidentiality\s+agreement)\b/i,
      /\b(?:this\s+agreement\s+(?:is\s+made|entered\s+into)|parties\s+hereto\s+agree)\b/i,
      /\b(?:terms\s+and\s+conditions|terms\s+of\s+service|privacy\s+policy)\b/i,
      /\b(?:indemnification|governing\s+law|jurisdiction|in\s+witness\s+whereof)\b/i,
      /\b(?:lease\s+agreement|rental\s+agreement|power\s+of\s+attorney|memorandum\s+of\s+understanding)\b/i,
      /\b(?:party\s+of\s+the\s+first\s+part|witnesseth|heretofore)\b/i,
    ],
    threshold: 2,
  },
  {
    type: "academic_paper",
    label: "academic research paper or publication",
    patterns: [
      /\babstract\b/i,
      /\b(?:keywords?|index\s+terms)\s*:/i,
      /\b(?:1\.\s*introduction|2\.\s*related\s+work|3\.\s*methodology|4\.\s*experimental\s+results|conclusions?\s+and\s+future\s+work)\b/i,
      /\b(?:ieee\s+transactions|proceedings\s+of\s+the|springer\s+nature|acm\s+digital\s+library)\b/i,
      /\b(?:doi\s*:\s*10\.\d{4,9}\/|arxiv:\d{4}\.\d{4,5})\b/i,
      /\b(?:references\s*\[1\]|bibliography\s*\[1\]|\[1\]\s+[A-Z][a-z]+)\b/i,
    ],
    threshold: 2,
  },
  {
    type: "certificate",
    label: "course certificate or diploma",
    patterns: [
      /\b(?:certificate\s+of\s+(?:completion|achievement|participation|appreciation|excellence|merit))\b/i,
      /\b(?:this\s+is\s+to\s+certify\s+that|has\s+successfully\s+completed\s+the\s+course)\b/i,
      /\b(?:is\s+hereby\s+awarded\s+(?:to|this)|certificate\s+awarded\s+to|presented\s+to)\b/i,
      /\b(?:course\s+certificate|certificate\s+id\s*:\s*[a-zA-Z0-9_-]+)\b/i,
    ],
    threshold: 1,
  },
  {
    type: "medical_report",
    label: "medical report or prescription",
    patterns: [
      /\b(?:patient\s+name|patient\s+id|diagnostic\s+report|clinical\s+laboratory)\b/i,
      /\b(?:prescription\b|dr\.\s+[a-z]+,\s*(?:m\.?d\.?|m\.?b\.?b\.?s\.?))\b/i,
      /\b(?:haemoglobin|blood\s+(?:pressure|sugar|glucose|count)|lipid\s+profile)\b/i,
      /\b(?:reference\s+range|specimen\s+type|test\s+name\s*\|\s*result)\b/i,
    ],
    threshold: 2,
  },
  {
    type: "tax_form",
    label: "tax or government form",
    patterns: [
      /\b(?:form\s+1040|w-2\s+wage|internal\s+revenue\s+service|tax\s+return)\b/i,
      /\b(?:income\s+tax\s+department|form\s+16\b|pan\s+card|aadhaar\s+card)\b/i,
      /\b(?:social\s+security\s+administration|passport\s+application)\b/i,
    ],
    threshold: 2,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// POSITIVE RESUME SIGNALS (Sections, Contact Info, Education/Job markers)
// ─────────────────────────────────────────────────────────────────────────────

const RESUME_SECTION_PATTERNS = [
  {
    name: "experience",
    regex: /(?:^|[\r\n])\s*(?:(?:work|professional|employment|career|relevant)\s+experience|work\s+history|experience|employment|work\s+background)\b/im,
  },
  {
    name: "education",
    regex: /(?:^|[\r\n])\s*(?:education(?:al)?(?:\s+(?:background|history|details|qualifications?))?|academic(?:s|\s+(?:background|history|qualifications?|record))?|qualifications?)\b/im,
  },
  {
    name: "skills",
    regex: /(?:^|[\r\n])\s*(?:(?:technical|core|key|professional|programming)?\s*skills|technologies|technical\s+(?:proficiency|competencies|stack|tools)|areas\s+of\s+expertise|tools\s+&(?:amp;)?\s+technologies)\b/im,
  },
  {
    name: "projects",
    regex: /(?:^|[\r\n])\s*(?:(?:key|academic|personal|selected|technical)?\s*projects|project\s+work|project\s+experience)\b/im,
  },
  {
    name: "summary",
    regex: /(?:^|[\r\n])\s*(?:(?:professional|executive|career)?\s*summary|(?:career\s+)?objective|about\s+me|profile|bio)\b/im,
  },
  {
    name: "certifications",
    regex: /(?:^|[\r\n])\s*(?:certifications?|certificates|licenses?|achievements?|honors?(?:\s+and\s+awards?)?|awards?)\b/im,
  },
];

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i;
const PHONE_REGEX = /(?:\+\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b[6-9]\d{9}\b/;
const SOCIAL_URL_REGEX = /\b(?:linkedin\.com|github\.com|gitlab\.com|portfolio|behance\.net|dribbble\.com)\b/i;
const DEGREE_KEYWORD_REGEX = /\b(?:b\.?tech|b\.?e\.?|b\.?s\.?|bachelor|m\.?tech|m\.?s\.?|master|ph\.?d|diploma|higher\s+secondary|cgpa|gpa|university|college|institute\s+of\s+technology)\b/i;
const DATE_RANGE_REGEX = /\b(?:20\d{2}\s*[-–—to]+\s*(?:20\d{2}|present|current)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+20\d{2})\b/i;

// ─────────────────────────────────────────────────────────────────────────────
// VALIDATOR FUNCTION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Validates whether the given raw document text represents a genuine resume.
 *
 * @param text The extracted text from the uploaded PDF or document.
 * @param fileName Optional file name for additional context.
 * @returns DocumentValidationResult containing verdict, detected doc type, and friendly error message.
 */
export function validateResumeDocument(
  text: string,
  fileName?: string
): DocumentValidationResult {
  const trimmed = (text || "").trim();
  const lower = trimmed.toLowerCase();

  // 1. Check for empty or unreadable text (e.g. image-only PDF, corrupt file)
  if (trimmed.length < 80) {
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    if (wordCount < 15) {
      return {
        isResume: false,
        confidence: 0,
        detectedDocType: "empty",
        reason: "Cannot analyze: Please upload a correct resume PDF.",
        detectedSections: [],
        hasContactInfo: false,
        negativeIndicators: ["Insufficient or empty text content"],
      };
    }
  }

  // 2. Identify positive resume sections and contact information
  const detectedSections: string[] = [];
  for (const section of RESUME_SECTION_PATTERNS) {
    if (section.regex.test(trimmed)) {
      detectedSections.push(section.name);
    }
  }

  const hasEmail = EMAIL_REGEX.test(trimmed);
  const hasPhone = PHONE_REGEX.test(trimmed);
  const hasSocial = SOCIAL_URL_REGEX.test(trimmed);
  const hasDegree = DEGREE_KEYWORD_REGEX.test(trimmed);
  const hasDateRange = DATE_RANGE_REGEX.test(trimmed);
  const hasContactInfo = hasEmail || hasPhone || hasSocial;

  // Degree or education keywords also count toward education if explicit heading was omitted
  if (hasDegree && !detectedSections.includes("education")) {
    detectedSections.push("education");
  }

  // 3. Scan for negative non-resume document archetypes
  let matchedNegativeType: DetectedDocumentType | null = null;
  let matchedNegativeLabel = "";
  const negativeIndicators: string[] = [];

  for (const archetype of NON_RESUME_ARCHETYPES) {
    let matchCount = 0;
    for (const pat of archetype.patterns) {
      if (pat.test(trimmed)) {
        matchCount++;
        negativeIndicators.push(pat.source);
      }
    }

    if (matchCount >= archetype.threshold) {
      matchedNegativeType = archetype.type;
      matchedNegativeLabel = archetype.label;
      break;
    }
  }

  // 4. Evaluate negative match against resume evidence
  // Even if a single certificate or paper pattern was found, does the document have 3+ standard resume sections?
  const hasSubstantialResumeStructure =
    detectedSections.length >= 3 && (hasContactInfo || (hasDegree && hasDateRange));

  if (matchedNegativeType && !hasSubstantialResumeStructure) {
    return {
      isResume: false,
      confidence: 10,
      detectedDocType: matchedNegativeType,
      reason: `Cannot analyze: The uploaded document appears to be a ${matchedNegativeLabel}, not a resume. Please upload a correct resume PDF.`,
      detectedSections,
      hasContactInfo,
      negativeIndicators,
    };
  }

  // 5. Check if document has minimal required resume sections
  // A valid resume must have at least 2 distinct sections (e.g. Education + Skills, or Experience + Education)
  // OR at least 1 section + contact info + degree/dates.
  const hasMinimumSections =
    detectedSections.length >= 2 ||
    (detectedSections.length === 1 && (hasEmail || hasPhone) && (hasDegree || hasDateRange));

  if (!hasMinimumSections) {
    return {
      isResume: false,
      confidence: 20,
      detectedDocType: "general_document",
      reason: "Cannot analyze: Please upload a correct resume PDF.",
      detectedSections,
      hasContactInfo,
      negativeIndicators,
    };
  }

  // 6. Passed validation: Document is a legitimate resume
  // Calculate confidence score (60 to 100)
  let confidence = 50;
  confidence += detectedSections.length * 10;
  if (hasEmail) confidence += 10;
  if (hasPhone) confidence += 10;
  if (hasDegree) confidence += 10;
  if (hasDateRange) confidence += 10;
  confidence = Math.min(100, Math.max(60, confidence));

  return {
    isResume: true,
    confidence,
    detectedDocType: "resume",
    reason: "Valid resume document verified successfully.",
    detectedSections,
    hasContactInfo,
    negativeIndicators: [],
  };
}

/**
 * Fast boolean check if text is likely a resume.
 */
export function isLikelyResume(text: string): boolean {
  return validateResumeDocument(text).isResume;
}
