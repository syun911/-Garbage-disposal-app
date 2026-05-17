import { parseCalendarHtml, ParseCalendarResult } from "./parseCalendar";
import { findPdfLinksInHtml, isPdfUrl, normalizeCalendarUrl, PdfCalendarError } from "./pdf";
import { isKawachinaganoUrl, loadKawachinaganoPreset, parseByDomain } from "./parsers";

export { PdfCalendarError, isPdfUrl, normalizeCalendarUrl };

const FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ja,en;q=0.9",
};

export type ImportCalendarResult = ParseCalendarResult & {
  calendarUrl: string;
  pdfLinks?: string[];
};

export async function importFromMunicipalityUrl(
  inputUrl: string
): Promise<ImportCalendarResult> {
  const calendarUrl = normalizeCalendarUrl(inputUrl);

  if (isKawachinaganoUrl(calendarUrl)) {
    return { ...loadKawachinaganoPreset(calendarUrl), calendarUrl };
  }

  if (isPdfUrl(calendarUrl)) {
    throw new PdfCalendarError(calendarUrl);
  }

  const res = await fetch(calendarUrl, { headers: FETCH_HEADERS });
  if (!res.ok) {
    throw new Error(`ページを取得できませんでした（${res.status}）`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/pdf")) {
    throw new PdfCalendarError(calendarUrl);
  }

  const html = await res.text();
  if (!html || html.length < 100) {
    throw new Error("ページの内容が空のようです");
  }

  const pdfLinks = findPdfLinksInHtml(html, calendarUrl);

  const domainResult = parseByDomain(calendarUrl, html);
  if (domainResult) {
    return { ...domainResult, calendarUrl, pdfLinks: pdfLinks.length ? pdfLinks : undefined };
  }

  const parsed = parseCalendarHtml(html, calendarUrl);
  if (parsed.types.every((t) => t.days.length === 0) && pdfLinks.length > 0) {
    parsed.warnings.push(
      `このページはPDFへのリンクのみのようです（${pdfLinks.length}件）。PDFのURLを貼るか、PC用スクリプトを使ってください。`
    );
  }

  return { ...parsed, calendarUrl, pdfLinks: pdfLinks.length ? pdfLinks : undefined };
}
