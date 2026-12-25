import { describe, expect, it } from "vitest";
import { centerSquareRect } from "./avatar-crop";

describe("centerSquareRect", () => {
  it("takes the middle of a wide image", () => expect(centerSquareRect(1200, 800)).toEqual({ sx: 200, sy: 0, size: 800 }));
  it("takes the middle of a tall image", () => expect(centerSquareRect(600, 1001)).toEqual({ sx: 0, sy: 200, size: 600 }));
  it("keeps a square whole", () => expect(centerSquareRect(500, 500)).toEqual({ sx: 0, sy: 0, size: 500 }));
});
