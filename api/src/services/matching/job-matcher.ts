const ignoredWords = new Set([
  "about", "after", "also", "and", "are", "from", "have", "into", "our", "that", "their", "this", "with", "your",
]);

function extractKeywords(text: string) {
  return [...new Set(text.toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) ?? [])]
    .filter((word) => !ignoredWords.has(word))
    .slice(0, 200);
}

export function matchJobDescription(resumeText: string, jobDescription: string) {
  const resumeKeywords = new Set(extractKeywords(resumeText));
  const jobKeywords = extractKeywords(jobDescription);
  const matchingKeywords = jobKeywords.filter((keyword) => resumeKeywords.has(keyword));
  const missingKeywords = jobKeywords.filter((keyword) => !resumeKeywords.has(keyword)).slice(0, 50);
  const matchScore = jobKeywords.length === 0 ? 0 : Math.round((matchingKeywords.length / jobKeywords.length) * 100);

  const isHighestScore = matchScore >= 95;
  const scoreGap = Math.max(0, 100 - matchScore);
  const verdict = isHighestScore
    ? `Highest Match! Your resume hits the top JD match tier (${matchScore}%).`
    : `Your resume matches ${matchScore}% of the job description. To hit 100%, add the missing keywords and skills below.`;

  const suggestions: string[] = [];
  if (missingKeywords.length > 0) {
    suggestions.push(`Add these missing keywords from the job description: ${missingKeywords.slice(0, 8).join(", ")}`);
    suggestions.push("Integrate these keywords directly into your experience bullet points and skills section.");
  } else {
    suggestions.push("Your resume matches all detected keywords from the job description!");
  }

  return {
    matchScore,
    isHighestScore,
    scoreGap,
    verdict,
    matchingKeywords,
    missingKeywords,
    suggestions,
  };
}
