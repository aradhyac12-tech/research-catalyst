/**
 * The full text shown on an article page is converted from the uploaded manuscript, so it carries the author names as they were typed in the file.
 * When an administrator corrects an author's name, the old spelling is replaced with the new one in the visible text (never inside tags).
 */
export function applyNameCorrections(html: string, fixes: Array<{ from: string; to: string }>): string {
  let out = html;
  for (const f of fixes) {
    const from = f.from.trim();
    const to = f.to.trim();
    if (!from || !to || from === to) continue;
    // Tolerant match: ignores capital letters, dots, commas and extra or non-breaking spaces between the words of the old name.
    const tokens = from.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!tokens.length) continue;
    const gap = "(?:[\\s.,;]|&nbsp;|&#160;|&#xa0;)+";
    const re = new RegExp("(?<![\\p{L}\\p{N}])" + tokens.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(gap) + "(?:\\.)?(?![\\p{L}\\p{N}])", "giu");
    const safe = to.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\$/g, "$$$$");
    out = out.split(/(<[^>]*>)/).map((part) => (part.startsWith("<") ? part : part.replace(re, safe))).join("");
  }
  return out;
}
