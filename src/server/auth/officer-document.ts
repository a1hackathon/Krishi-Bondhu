export const MAX_OFFICER_DOCUMENT_BYTES = 5 * 1024 * 1024;

export type OfficerDocumentMime = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";

/** Detects the document type from its leading bytes; the browser-supplied type is never trusted. */
export function detectOfficerDocumentMime(data: Uint8Array): OfficerDocumentMime | null {
  if (data.length >= 5 && String.fromCharCode(...data.slice(0, 5)) === "%PDF-") return "application/pdf";
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => data[index] === byte)) return "image/png";
  if (
    data.length >= 12 &&
    String.fromCharCode(...data.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...data.slice(8, 12)) === "WEBP"
  ) return "image/webp";
  return null;
}

/** Keeps only a safe base name for display, limited to 120 characters. */
export function safeDocumentFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[^\p{L}\p{N} ._()-]/gu, "_").trim().slice(0, 120);
  return cleaned || "document";
}
