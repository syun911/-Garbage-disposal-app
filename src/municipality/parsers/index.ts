import { ParseCalendarResult } from "../parseCalendar";
import { parseCalendarHtml } from "../parseCalendar";
import { isKawachinaganoUrl, loadKawachinaganoPreset } from "./kawachinagano";

export { isKawachinaganoUrl, loadKawachinaganoPreset };

const DOMAIN_PARSERS: Record<
  string,
  (html: string, url: string) => ParseCalendarResult
> = {};

export function parseByDomain(url: string, html: string): ParseCalendarResult | null {
  if (isKawachinaganoUrl(url)) {
    return loadKawachinaganoPreset(url);
  }
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const parser = DOMAIN_PARSERS[host] ?? DOMAIN_PARSERS[`www.${host}`];
    if (parser) return parser(html, url);
  } catch {
    return null;
  }
  return null;
}

/** 汎用パーサー（ドメイン専用が無いとき fetch 側で parseCalendarHtml を使う） */
export function parseGeneric(html: string, url: string): ParseCalendarResult {
  return parseCalendarHtml(html, url);
}
