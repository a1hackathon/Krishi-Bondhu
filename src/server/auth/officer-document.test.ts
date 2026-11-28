import { describe, expect, it } from "vitest";
import { detectOfficerDocumentMime, safeDocumentFileName } from "./officer-document";

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new Uint8Array([...text].map((char) => char.charCodeAt(0)));

describe("officer document type detection", () => {
  it("accepts PDF, JPEG, PNG and WebP by their leading bytes", () => {
    expect(detectOfficerDocumentMime(ascii("%PDF-1.7\n..."))).toBe("application/pdf");
    expect(detectOfficerDocumentMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectOfficerDocumentMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectOfficerDocumentMime(ascii("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });

  it("rejects other content, including a renamed file", () => {
    expect(detectOfficerDocumentMime(ascii("<html><script>alert(1)</script>"))).toBeNull();
    expect(detectOfficerDocumentMime(ascii("MZ\x90\0"))).toBeNull();
    expect(detectOfficerDocumentMime(new Uint8Array())).toBeNull();
  });
});

describe("safeDocumentFileName", () => {
  it("keeps only a safe base name", () => {
    expect(safeDocumentFileName("C:\\temp\\../nid card.pdf")).toBe("nid card.pdf");
    expect(safeDocumentFileName("<img onerror>.png")).toBe("_img onerror_.png");
    expect(safeDocumentFileName("")).toBe("document");
  });
});
