import { clean, findDateRange } from "./text-utils";

const DEGREE =
  /\b(bachelor(?:'s)?|master(?:'s)?|phd|doctorate|b\.?\s*tech|b\.?e\.?|m\.?\s*tech|m\.?e\.?|b\.?s\.?|b\.?a\.?|m\.?s\.?|m\.?b\.?a\.?|bca|mca|b\.?sc|m\.?sc|b\.?com|m\.?com|associate(?:'s)?|diploma|intermediate|higher secondary|senior secondary|high school|secondary|ssc|hsc|cbse|icse|10th|12th|class x|class xii|pgdm)\b/i;
const INSTITUTION = /\b(university|college|institute|school|schools|academy|polytechnic|campus|vidyalaya)\b/i;
const STREAM = /\b(MPC|BiPC|MEC|CEC|HEC|CSE|ECE|EEE)\b/i;
const FIELD = /\b(engineering|science|sciences|technology|computer|computing|electronics|electrical|mechanical|civil|chemical|information|mathematics|physics|chemistry|biology|commerce|economics|business|management|finance|accounting|arts|design|data|software|communication|statistics|biotechnology|artificial intelligence|machine learning)\b/i;
const LOCATION_PART = /^(?:india|remote|[A-Z][a-z]+(?:\s[A-Z][a-z]+)?(?:,\s*[A-Z][a-z]+(?:\s[A-Z][a-z]+)?){0,2})$/;
const CITY = /\b(hyderabad|bengaluru|bangalore|pune|mumbai|chennai|delhi|noida|greater noida|gurgaon|gurugram|kolkata|ahmedabad|jaipur|kochi|visakhapatnam|vizag|vijayawada|warangal|coimbatore|nagpur|lucknow|chandigarh|telangana|andhra pradesh|karnataka|tamil nadu|maharashtra|india)\b/i;

export type EducationIdentity = {
  institution: string | null;
  degree: string | null;
  fieldOfStudy: string | null;
};

function blank(): EducationIdentity {
  return { institution: null, degree: null, fieldOfStudy: null };
}

const tidy = (s: string) => s.replace(/^[\s|,·–—-]+|[\s|,·–—-]+$/g, "").replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s+/g, " ").trim();
const isLocation = (part: string) => CITY.test(part) && LOCATION_PART.test(part) && !INSTITUTION.test(part);

/** School, degree, and field are read from the header line. The model is not asked to invent them. */
export function readEducationIdentity(header: string): EducationIdentity {
  const range = findDateRange(header);
  let line = clean(header);
  if (range?.text) line = clean(line.replace(range.text, ""));
  line = tidy(line);
  if (!line) return blank();

  const parts = line
    .split(/\s*\|\s*|\s{2,}|\s[·–—]\s|\s-\s|,\s*/)
    .map(tidy)
    .filter((part) => part && /[A-Za-z]/.test(part) && !isLocation(part) && !/^(?:c?gpa|percentage|grade)\b/i.test(part));
  // "Sri Chaitanya High School" names a school even though "high school" is also a qualification.
  const namedSchool = (part: string) => INSTITUTION.test(part) && (!DEGREE.test(part) || part.split(/\s+/).length >= 3);
  let institution = parts.find((part) => namedSchool(part)) ?? null;
  const degreeIndex = parts.findIndex((part) => DEGREE.test(part) && part !== institution);
  let degree = degreeIndex >= 0 ? parts[degreeIndex] : null;
  let fieldOfStudy: string | null = null;
  let fieldIndex = degreeIndex + 1;

  if (degree && parts[fieldIndex] && DEGREE.test(parts[fieldIndex]) && parts[fieldIndex] !== institution && !INSTITUTION.test(parts[fieldIndex])) {
    degree = `${degree} - ${parts[fieldIndex]}`;
    fieldIndex += 1;
  }

  if (!institution && parts.length > 1 && degree && parts[0] !== parts[degreeIndex]) institution = parts[0];
  if (!institution && parts.length === 1 && !degree) institution = parts[0];

  if (degree) {
    const inField = degree.match(/^(.*?)\s+in\s+(.+)$/i);
    if (inField) {
      degree = inField[1].trim();
      fieldOfStudy = inField[2].replace(/^\((.*)\)$/, "$1").trim();
    }
    const paren = degree.match(/\(([^)]+)\)/);
    if (!fieldOfStudy && paren && FIELD.test(paren[1]) && !/^[A-Z.]{2,8}$/.test(paren[1])) {
      fieldOfStudy = paren[1].trim();
      degree = tidy(degree.replace(paren[0], ""));
    }
    const stream = degree.match(STREAM);
    if (stream && !fieldOfStudy) {
      fieldOfStudy = stream[1].toUpperCase();
      degree = degree.replace(stream[0], "").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
    }
    if (/intermediate/i.test(degree)) degree = "Intermediate";
  }

  if (degree && !fieldOfStudy && degreeIndex >= 0) {
    const next = parts[fieldIndex];
    if (next && next !== institution && FIELD.test(next) && !/\d/.test(next) && !INSTITUTION.test(next)) fieldOfStudy = next;
  }

  return {
    institution: institution ? tidy(institution) : null,
    degree: degree ? tidy(degree) : null,
    fieldOfStudy: fieldOfStudy ? tidy(fieldOfStudy) : null,
  };
}
