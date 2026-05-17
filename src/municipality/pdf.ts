export class PdfCalendarError extends Error {
  readonly pdfUrl: string;

  constructor(pdfUrl: string) {
    super("ごみカレンダーがPDF形式のため、アプリからは自動読み込みできません");
    this.name = "PdfCalendarError";
    this.pdfUrl = pdfUrl;
  }
}

export function normalizeCalendarUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("URLを入力してください");
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function isPdfUrl(input: string): boolean {
  try {
    const url = new URL(normalizeCalendarUrl(input));
    if (/\.pdf$/i.test(url.pathname)) return true;
    if (/pdf/i.test(url.searchParams.get("type") ?? "")) return true;
    return false;
  } catch {
    return /\.pdf(\?|$)/i.test(input.trim());
  }
}

/** HTMLページ内の .pdf リンクを探す */
export function findPdfLinksInHtml(html: string, pageUrl: string): string[] {
  const base = new URL(pageUrl);
  const found = new Set<string>();

  const re = /href\s*=\s*["']([^"']+\.pdf[^"']*)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      found.add(new URL(m[1], base).href);
    } catch {
      /* skip */
    }
  }
  return [...found];
}
