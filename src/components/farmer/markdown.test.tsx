import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "./markdown";

const html = (text: string) => renderToStaticMarkup(<Markdown text={text} />);

describe("Markdown", () => {
  it("renders headings, lists, bold and italic", () => {
    const out = html("### জমি ১\n* **গম** চাষ *ভালো*\n* মসুর\n\n1. এক\n2. দুই");
    expect(out).toContain('<p class="font-bold">জমি ১</p>');
    expect(out).toContain("<ul");
    expect(out).toContain("<li><strong>গম</strong> চাষ <em>ভালো</em></li>");
    expect(out).toContain("<ol");
  });

  it("escapes markup in the model's text", () => {
    expect(html("<img src=x onerror=alert(1)>")).toContain("&lt;img");
  });
});
