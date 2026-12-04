/**
 * Validation utilities for Candidate Contact Information
 * Enforces realistic human names, international phone numbers with country codes + 10 digits,
 * and genuine email addresses with legitimate domain formats.
 */

// Common keyboard mash sequences
const MASH_PATTERNS = [
  /asdf|dfgh|ghjk|hjkl|zxcv|xcvb|cvbn|vbnm|qwer|wert|erty|rtyu|tyui|yuio|uiop/i,
  /rtygh|fghg|ghjhy|ytrer|tgyth|dfhu|huhy|hyrf|yrfu|etbef|etbes|etbet|etfbh|etfvg|sertb|sfvge/i,
];

// Blocked dummy/placeholder domains
const BLOCKED_DOMAINS = new Set([
  "bye.com",
  "test.com",
  "example.com",
  "sample.com",
  "fake.com",
  "temp.com",
  "tempmail.com",
  "mailinator.com",
  "throwaway.com",
  "10minutemail.com",
  "yopmail.com",
  "guerrillamail.com",
  "dispostable.com",
  "sharklasers.com",
  "xyz.com",
  "asdf.com",
  "none.com",
  "domain.com",
  "email.com",
]);

// Blocked dummy/placeholder usernames
const BLOCKED_USERNAMES = new Set([
  "hi",
  "bye",
  "test",
  "fake",
  "asdf",
  "qwerty",
  "admin",
  "user",
  "noone",
  "nobody",
  "null",
  "undefined",
  "sample",
  "example",
  "a",
  "b",
  "xyz",
  "hello",
  "someone",
]);

export function isGibberishToken(word: string): boolean {
  if (!word) return false;
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length < 3) return false;

  // Impossible initial consonant clusters in English/Latin names
  if (/^(df|fg|gj|gk|gx|hj|hk|hx|jk|jl|jx|qx|qz|tx|vx|wx|zx|cvb|vbn|hjk|dfg)/i.test(clean)) {
    return true;
  }

  // 4 or more consecutive consonants (excluding words like 'christ')
  if (/[bcdfghjklmnpqrstvwxz]{4,}/i.test(clean) && !/christ|schmidt|string|spring/i.test(clean)) {
    return true;
  }

  // Vowel ratio check for words length >= 4 (vowels: a, e, i, o, u, y)
  const vowels = (clean.match(/[aeiouy]/gi) || []).length;
  if (vowels === 0 || (clean.length >= 4 && vowels / clean.length < 0.2)) {
    return true;
  }

  // Repeated identical character 3+ times (e.g. 'aaa', 'fff')
  if (/([a-z])\1{2,}/i.test(clean)) {
    return true;
  }

  // Keyboard row mashes
  if (MASH_PATTERNS.some((pat) => pat.test(clean))) {
    return true;
  }

  return false;
}

const BLOCKED_NAME_WORDS = new Set([
  "test",
  "testing",
  "dummy",
  "fake",
  "sample",
  "example",
  "admin",
  "user",
  "none",
  "nobody",
  "noone",
  "null",
  "undefined",
  "temp",
  "bullshit",
  "placeholder",
  "first",
  "last",
  "name",
  "asdf",
  "qwerty",
  "demo",
]);

export function validateFullName(name: string): { isValid: boolean; error?: string } {
  const trimmed = (name || "").trim();
  if (!trimmed) {
    return { isValid: false, error: "Full name is required." };
  }

  // Must only contain letters, spaces, hyphens, and apostrophes
  if (!/^[a-zA-Z\s'.-]+$/.test(trimmed)) {
    return { isValid: false, error: "Name should only contain letters, spaces, and hyphens." };
  }

  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    return {
      isValid: false,
      error: "Please enter your full name (both first and last name, e.g. Alex Morgan).",
    };
  }

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (part.length < 2) {
      return { isValid: false, error: "Each part of your name must be at least 2 letters long." };
    }
    if (BLOCKED_NAME_WORDS.has(lower)) {
      return { isValid: false, error: `"${part}" is a placeholder or invalid name.` };
    }
    if (isGibberishToken(part)) {
      return { isValid: false, error: `"${part}" does not look like a genuine human name.` };
    }
  }

  return { isValid: true };
}

export function validatePhoneNumber(phone: string): { isValid: boolean; error?: string } {
  const trimmed = (phone || "").trim();
  if (!trimmed) {
    return { isValid: false, error: "Phone number is required." };
  }

  // Must start with '+' followed by country code (1 to 4 digits)
  const countryCodeMatch = trimmed.match(/^\+(\d{1,4})[\s.-]?(.*)$/);
  if (!countryCodeMatch) {
    return {
      isValid: false,
      error: "Phone number must start with a '+' and country code (e.g. +91 9876543210 or +1 4155552671).",
    };
  }

  const countryCode = countryCodeMatch[1];
  const rest = countryCodeMatch[2];
  const nationalDigits = rest.replace(/\D/g, "");

  if (nationalDigits.length !== 10) {
    return {
      isValid: false,
      error: `Phone number must have exactly 10 digits after the country code (+${countryCode}). You entered ${nationalDigits.length} digits.`,
    };
  }

  // Reject all identical digits (+91 0000000000, 9999999999, etc.)
  if (/^(\d)\1{9}$/.test(nationalDigits)) {
    return { isValid: false, error: "Phone number cannot be all identical digits." };
  }

  // Reject obvious sequential digits
  if (nationalDigits === "1234567890" || nationalDigits === "0123456789") {
    return { isValid: false, error: "Please enter your genuine phone number." };
  }

  return { isValid: true };
}

export function validateEmail(email: string): { isValid: boolean; error?: string } {
  const trimmed = (email || "").trim().toLowerCase();
  if (!trimmed) {
    return { isValid: false, error: "Email address is required." };
  }

  // Strict email format: user@domain.tld
  const emailRegex = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,12})$/;
  if (!emailRegex.test(trimmed)) {
    return {
      isValid: false,
      error: "Please enter a valid email format (e.g. yourname@domain.com).",
    };
  }

  const [username, domain] = trimmed.split("@");

  if (username.length < 3) {
    return { isValid: false, error: "Email username is too short." };
  }

  if (BLOCKED_DOMAINS.has(domain)) {
    return {
      isValid: false,
      error: `"${domain}" is a placeholder domain. Please enter your real email address.`,
    };
  }

  if (BLOCKED_USERNAMES.has(username) && (BLOCKED_DOMAINS.has(domain) || domain.startsWith("bye") || domain.startsWith("test"))) {
    return {
      isValid: false,
      error: `"${trimmed}" is an invalid placeholder email. Please provide your real email address.`,
    };
  }

  if (username === domain.split(".")[0]) {
    return {
      isValid: false,
      error: "Placeholder email detected. Please provide your genuine email address.",
    };
  }

  if (isGibberishToken(username) && username.length >= 6) {
    return { isValid: false, error: "Email address username appears to be keyboard mash." };
  }

  return { isValid: true };
}
