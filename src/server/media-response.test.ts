import { describe, expect, it } from "vitest";
import { mediaResponse } from "./media-response";

const data = Buffer.from("0123456789");
const req = (range?: string) => new Request("http://x/", { headers: range ? { range } : {} });

describe("mediaResponse", () => {
  it("returns the whole file without a range", async () => {
    const res = mediaResponse(req(), "video/mp4", data, {});
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("0123456789");
  });
  it("serves a byte range, an open range and a suffix range", async () => {
    const a = mediaResponse(req("bytes=2-4"), "video/mp4", data, {});
    expect(a.status).toBe(206);
    expect(a.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(await a.text()).toBe("234");
    expect(await mediaResponse(req("bytes=7-"), "video/mp4", data, {}).text()).toBe("789");
    expect(await mediaResponse(req("bytes=-3"), "video/mp4", data, {}).text()).toBe("789");
  });
  it("rejects a range past the end", () => {
    expect(mediaResponse(req("bytes=10-"), "video/mp4", data, {}).status).toBe(416);
  });
});
