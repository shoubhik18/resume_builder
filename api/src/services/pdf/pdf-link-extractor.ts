import zlib from "zlib";

/**
 * Extracts all embedded URI links and hyperlinks from a raw PDF buffer.
 * Reads both uncompressed PDF dictionary objects and compressed FlateDecode streams.
 */
export function extractPdfEmbeddedLinks(buffer: Buffer): string[] {
  const links = new Set<string>();
  const str = buffer.toString("latin1");

  function scanTextForUris(content: string) {
    // 1. PDF Annotation URI targets: /URI (http...) or /URI <hex>
    const uriRegex = /\/URI\s*(?:\(([^)]+)\)|<([0-9a-fA-F]+)>)/g;
    let m: RegExpExecArray | null;
    while ((m = uriRegex.exec(content)) !== null) {
      let url = m[1];
      if (!url && m[2]) {
        try {
          url = Buffer.from(m[2], "hex").toString("utf8");
        } catch {}
      }
      if (url) {
        // Decode standard PDF escaped characters \(, \), \\, \r, \n
        url = url
          .trim()
          .replace(/\\([()\\])/g, "$1")
          .replace(/\\r/g, "")
          .replace(/\\n/g, "");
        // Clean leading/trailing quotes or brackets
        url = url.replace(/^[<"']+|[>"']+$/g, "").trim();
        // Fix malformed URLs like "https:www.linkedin.com" -> "https://www.linkedin.com"
        url = url.replace(/^(https?):(?!\/\/)/i, "$1://");
        const isIgnored =
          /\b(?:ams\.org|w3\.org|adobe\.com|sil\.org|tug\.org|latex-project\.org|ctan\.org|apache\.org|schema\.org|gust\.org\.pl|miktex\.org|overleaf\.com|fontawesome\.com)\b/i.test(url) ||
          /\/(?:fonts?|licenses?)\b/i.test(url) ||
          /\.(?:txt|otf|ttf|woff2?|map)$/i.test(url);
        if (
          !isIgnored &&
          (/^(?:https?:\/\/|mailto:)/i.test(url) ||
            /linkedin\.com|lnkd\.in|github\.com/i.test(url))
        ) {
          links.add(url);
        }
      }
    }

    // 2. Direct web URLs in raw or decompressed stream content (excluding font/schema comments)
    const directUrlRegex =
      /https?:\/\/(?:www\.)?(?:linkedin\.com\/(?:in\/[^\s)<>"']+|[^\s)<>"']+)|lnkd\.in\/[^\s)<>"']+|github\.com\/[^\s)<>"']+|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}[^\s)<>"']*)/gi;
    let dMatch: RegExpExecArray | null;
    while ((dMatch = directUrlRegex.exec(content)) !== null) {
      let cleanUrl = dMatch[0].trim().replace(/[.,;:)\]}>"']+$/, "");
      cleanUrl = cleanUrl.replace(/^(https?):(?!\/\/)/i, "$1://");
      const isIgnored =
        /\b(?:ams\.org|w3\.org|adobe\.com|sil\.org|tug\.org|latex-project\.org|ctan\.org|apache\.org|schema\.org|gust\.org\.pl|miktex\.org|overleaf\.com|fontawesome\.com)\b/i.test(cleanUrl) ||
        /\/(?:fonts?|licenses?)\b/i.test(cleanUrl) ||
        /\.(?:txt|otf|ttf|woff2?|map)$/i.test(cleanUrl);
      if (!isIgnored) {
        links.add(cleanUrl);
      }
    }
  }

  // Scan uncompressed PDF structure
  scanTextForUris(str);

  // Scan FlateDecode streams across all pages
  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  let sm: RegExpExecArray | null;
  while ((sm = streamRegex.exec(str)) !== null) {
    const streamBuf = Buffer.from(sm[1], "latin1");
    try {
      const decompressed = zlib.inflateSync(streamBuf).toString("utf8");
      scanTextForUris(decompressed);
    } catch {
      try {
        const decompressed = zlib.inflateRawSync(streamBuf).toString("utf8");
        scanTextForUris(decompressed);
      } catch {}
    }
  }

  return Array.from(links);
}
