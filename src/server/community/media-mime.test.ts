import { describe, expect, it } from "vitest";
import { detectMediaMime, mediaTypeOf } from "./community";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);

describe("detectMediaMime", () => {
  it("recognises photos and videos by their leading bytes", () => {
    expect(detectMediaMime(bytes(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(detectMediaMime(bytes(0, 0, 0, 0x18, ...Buffer.from("ftypisom")))).toBe("video/mp4");
    expect(detectMediaMime(bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe("video/webm");
    expect(detectMediaMime(bytes(...Buffer.from("<html>")))).toBeNull();
  });
  it("maps a stored type to image or video", () => {
    expect(mediaTypeOf("video/mp4")).toBe("video");
    expect(mediaTypeOf("image/png")).toBe("image");
    expect(mediaTypeOf(null)).toBeNull();
  });
});
