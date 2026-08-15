import { describe, expect, it } from "vitest";
import { decodeItemFields, decodeQuestionOptions, decodeSkills } from "./decoders";

describe("content persistence decoders", () => {
  it("returns safe fallbacks for malformed stored JSON", () => {
    expect(decodeSkills("not-json")).toEqual({ ok: false, value: [] });
    expect(decodeItemFields('["wrong"]')).toEqual({ ok: false, value: {} });
    expect(decodeQuestionOptions('{"wrong":true}')).toEqual({ ok: false, value: [] });
  });

  it("accepts only supported skills and string values", () => {
    expect(decodeSkills('["Reading","Speaking"]')).toEqual({ ok: true, value: ["Reading", "Speaking"] });
    expect(decodeItemFields('{"front":"hello","back":"hola"}')).toEqual({
      ok: true,
      value: { front: "hello", back: "hola" },
    });
    expect(decodeQuestionOptions('["one","two"]')).toEqual({ ok: true, value: ["one", "two"] });
  });
});
