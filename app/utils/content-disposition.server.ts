/**
 * A Content-Disposition header that works for any file name. Headers only
 * carry plain ASCII, so the name goes in twice: an ASCII stand-in for old
 * clients ("—" becomes "-", other characters "_"), and the real name encoded
 * for every browser that reads `filename*` (RFC 6266).
 */
export function contentDisposition(
  type: "inline" | "attachment",
  filename: string,
) {
  const clean = filename.replace(/[\r\n"\\/]/g, "").trim() || "document";
  const ascii = clean
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7e]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}
