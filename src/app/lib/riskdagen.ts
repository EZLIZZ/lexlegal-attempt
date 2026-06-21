const BASE = "https://data.riksdagen.se";

export interface SearchResult {
  id: string;
  titel: string;
  beteckning: string; // SFS number e.g. "1982:80"
}

export interface DocumentResult {
  id: string;
  titel: string;
  beteckning: string;
  text: string; 
}

export async function searchSFS(query: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    sok: query,
    doktyp: "sfs",
    utformat: "json",
    sort: "rel",
    sortorder: "desc",
    a: "s",
  });

  const url = `${BASE}/dokumentlista/?${params.toString()}`;

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 }, // cache for 1 hour
  });

  if (!res.ok) {
    throw new Error(`Riksdagen search failed: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();

  // The API wraps results in dokumentlista.dokument
  const docs = data?.dokumentlista?.dokument;
  if (!docs || !Array.isArray(docs)) return [];

  return docs
    .filter((d: Record<string, string>) => d.id && d.titel)
    .map((d: Record<string, string>) => ({
      id: d.id as string,
      titel: d.titel as string,
      beteckning: d.beteckning as string ?? "",
    }));
}

export async function getDocument(id: string): Promise<DocumentResult> {
  const url = `${BASE}/dokument/${id}.json`;

  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
  });

  if (!res.ok) {
    throw new Error(`Riksdagen fetch failed: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const doc = data?.dokumentstatus?.dokument ?? data?.dokument;

  if (!doc) {
    throw new Error(`Document ${id} not found in response`);
  }

  const rawHtml: string = doc.html ?? doc.text ?? "";
  const cleanedText = cleanHtml(rawHtml);

  return {
    id: doc.id ?? doc.dok_id ?? id,
    titel: doc.titel ?? "",
    beteckning: doc.beteckning ?? "",
    text: cleanedText,
  };
}

function cleanHtml(html: string): string {
  // Remove script/style blocks first
  let text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");

  // Convert block elements to newlines before stripping tags
  text = text
    .replace(/<\/?(p|div|br|li|h[1-6]|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, ""); // strip all remaining tags

  // Decode common HTML entities
  text = text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

  // Collapse excessive whitespace / blank lines
  text = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join("\n");

  // Trim to 8000 chars — enough for a complete statute, small enough for context
  const MAX = 8000;
  if (text.length > MAX) {
    text = text.slice(0, MAX) + "\n\n[...document truncated for brevity...]";
  }

  return text.trim();
}