export type Provider = "gemini" | "groq";

export function availableProviders(): Provider[] {
  const p: Provider[] = [];
  if (process.env.GEMINI_API_KEY?.trim()) p.push("gemini");
  if (process.env.GROQ_API_KEY?.trim()) p.push("groq");
  return p;
}

const TIMEOUT = Number(process.env.RESUME_V2_TIMEOUT_MS ?? 45000);

export async function callJson(provider: Provider, system: string, user: string): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT);
  if (provider === "gemini") {
    const model = process.env.RESUME_V2_GEMINI_MODEL ?? "gemini-3.6-flash";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 8192 },
        }),
      },
    );
    if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data: any = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? "").join("") ?? "";
    if (!text) throw new Error("gemini: empty response");
    return text;
  }

  const model = process.env.RESUME_V2_GROQ_MODEL ?? process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 8192,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  });
  if (!res.ok) throw new Error(`groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data: any = await res.json();
  const text = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("groq: empty response");
  return text;
}

export const stripFences = (s: string) => s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
