import { describe, expect, it } from "vitest";

import { isJsonContentType, isSameOrigin } from "@/backend/http/request";

describe("isSameOrigin", () => {
  it("matches the Origin host to the Host header", () => {
    expect(isSameOrigin("https://app.example.com", "app.example.com")).toBe(true);
    expect(isSameOrigin("http://localhost:3200", "localhost:3200")).toBe(true);
    expect(isSameOrigin("https://APP.example.com", "app.example.com")).toBe(true);
  });
  it("rejects missing, foreign, malformed and port-mismatched origins", () => {
    expect(isSameOrigin(null, "app.example.com")).toBe(false);
    expect(isSameOrigin("https://evil.example", "app.example.com")).toBe(false);
    expect(isSameOrigin("http://localhost:3000", "localhost:3200")).toBe(false);
    expect(isSameOrigin("null", "app.example.com")).toBe(false);
    expect(isSameOrigin("https://app.example.com", null)).toBe(false);
  });
});

describe("isJsonContentType", () => {
  it("requires application/json", () => {
    expect(isJsonContentType("application/json")).toBe(true);
    expect(isJsonContentType("application/json; charset=utf-8")).toBe(true);
    expect(isJsonContentType("text/plain")).toBe(false);
    expect(isJsonContentType("application/jsonx")).toBe(false);
    expect(isJsonContentType(null)).toBe(false);
  });
});
