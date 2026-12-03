/** The pure rules of the backend. Database behaviour needs tests against D1, which are not written yet. */
import { createEmailVerificationToken } from "better-auth/api";
import { verifyJWT } from "better-auth/crypto";
import { describe, expect, it } from "vitest";

import { meterState } from "@/shared/domain/billing/meter";
import { looseKey, mentionsAnyName, similarity, strictKey } from "@/shared/domain/prompts/prompt-text";
import { parseCsvObjects } from "@/shared/domain/text/csv";

import { confirmLinkPayload } from "@/backend/auth/confirm-email";
import { overLimit, periodsEndingAt } from "@/backend/modules/billing/service";
import { bare, nextCompetitorStatus } from "@/backend/modules/competitors/service";
import { skipReason } from "@/backend/modules/prompts/bulk";
import { readImportRow } from "@/backend/modules/prompts/import";
import { nextPromptStatus } from "@/backend/modules/prompts/service";
import { isPublicAddress } from "@/backend/modules/websites/inspect";
import { nextStatus } from "@/backend/modules/websites/service";
import { can, PERMISSIONS } from "@/backend/tenancy/permissions";
import { publicPageUrl } from "@/backend/core/validation";

describe("email confirmation link", () => {
  const secret = "test-only-secret-of-at-least-32-characters";
  const accepts = async (token: string) => confirmLinkPayload.safeParse(await verifyJWT(token, secret)).success;

  it("accepts the link the library makes for a new account", async () => {
    expect(await accepts(await createEmailVerificationToken(secret, "person@example.com", undefined, 60, { userId: "user_1" }))).toBe(true);
  });

  it("refuses an expired link, another secret, a change-of-address link and a link naming no account", async () => {
    expect(await accepts(await createEmailVerificationToken(secret, "person@example.com", undefined, -60, { userId: "user_1" }))).toBe(false);
    expect(await accepts(await createEmailVerificationToken(`${secret}x`, "person@example.com", undefined, 60, { userId: "user_1" }))).toBe(false);
    expect(await accepts(await createEmailVerificationToken(secret, "person@example.com", "other@example.com", 60, { userId: "user_1" }))).toBe(false);
    expect(await accepts(await createEmailVerificationToken(secret, "person@example.com", undefined, 60))).toBe(false);
  });
});

describe("domain check address safety", () => {
  it("refuses private, loopback, link-local, metadata and reserved addresses", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.9", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "198.18.0.1"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    for (const address of ["::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "64:ff9b::a00:1", "2001:db8::1", "not-an-address", "1.2.3", "1:2:3"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });

  it("accepts public addresses", () => {
    for (const address of ["1.1.1.1", "8.8.8.8", "172.15.0.1", "172.32.0.1", "104.16.132.229", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
      expect(isPublicAddress(address), address).toBe(true);
    }
  });

  it("counts www and the bare domain of a competitor as one site", () => {
    expect(bare("www.hazelsoft.net")).toBe("hazelsoft.net");
    expect(bare("blog.hazelsoft.net")).toBe("blog.hazelsoft.net");
    expect(bare("www.pk")).toBe("www.pk");
  });

  it("accepts only public http pages without credentials or ports", () => {
    expect(publicPageUrl("https://Tetralogicx.com/about#team")).toEqual({ url: "https://tetralogicx.com/about", host: "tetralogicx.com" });
    for (const bad of ["ftp://tetralogicx.com/", "https://user:pw@tetralogicx.com/", "https://tetralogicx.com:8443/", "http://127.0.0.1/", "http://localhost/", "http://intranet.local/", "tetralogicx.com"]) {
      expect("error" in publicPageUrl(bad), bad).toBe(true);
    }
  });
});

describe("status rules", () => {
  it("restores a website and a prompt without starting them again", () => {
    expect(nextStatus("archived", "restore", "active")).toBe("paused");
    expect(nextPromptStatus("archived", "restore")).toBe("draft");
    expect(nextPromptStatus("archived", "activate")).toBeNull();
    expect(nextPromptStatus("draft", "resume")).toBeNull();
    expect(nextPromptStatus("paused", "resume")).toBe("active");
  });

  it("keeps a suggestion a suggestion until a person confirms it", () => {
    expect(nextCompetitorStatus("suggested", "confirm", false)).toBe("confirmed");
    expect(nextCompetitorStatus("archived", "restore", false)).toBe("suggested");
    expect(nextCompetitorStatus("archived", "restore", true)).toBe("confirmed");
    expect(nextCompetitorStatus("confirmed", "confirm", true)).toBeNull();
  });

  it("explains every skipped prompt in a bulk action", () => {
    const row = { status: "draft" as const, groupId: null };
    expect(skipReason(row, { action: "activate" })).toBeNull();
    expect(skipReason(row, { action: "pause" })).toBe("wrong_status");
    expect(skipReason(row, { action: "move_to_group", groupId: null })).toBe("no_change");
    expect(skipReason(row, { action: "copy" })).toBeNull();
    expect(skipReason({ ...row, status: "archived" }, { action: "move_to_group", groupId: "pgr_1" })).toBe("wrong_status");
  });
});

describe("permissions", () => {
  it("follows the plan's matrix", () => {
    expect(can("editor", "prompt.write")).toBe(true);
    expect(can("editor", "fix.approve")).toBe(false);
    expect(can("editor", "website.channels.manage")).toBe(false);
    expect(can("auditor", "audit.run")).toBe(true);
    expect(can("auditor", "prompt.write")).toBe(false);
    expect(can("viewer", "audit.run")).toBe(false);
    expect(can("admin", "billing.manage")).toBe(false);
    expect(can("owner", "billing.manage")).toBe(true);
    for (const roles of Object.values(PERMISSIONS)) expect(roles).toContain("owner");
  });
});

describe("prompt wording keys", () => {
  const ZWNJ = String.fromCharCode(0x200c);

  it("treats only punctuation, case and composed forms as the same prompt", () => {
    expect(strictKey("What is the BEST agency?")).toBe(strictKey("what is the best agency"));
    expect(strictKey("Café near me")).toBe(strictKey("Café near me".normalize("NFD")));
    expect(similarity("best web design agency in Lahore", "best web design agencies in Karachi")).toBeLessThan(0.8);
  });

  it("does not split Urdu letters or merge different words", () => {
    expect(strictKey("آم کہاں ملتے ہیں")).not.toBe(strictKey("ا م کہاں ملتے ہیں"));
    expect(strictKey("کہاں؟")).toBe(strictKey("کہاں"));
    // Hindi "kam" (work) and "kum" (less) differ only by a vowel sign.
    expect(strictKey("काम")).not.toBe(strictKey("कम"));
  });

  it("only warns for vowel marks, Arabic letter forms, eastern digits and joiners", () => {
    expect(strictKey("مَتجر")).not.toBe(strictKey("متجر"));
    expect(looseKey("مَتجر")).toBe(looseKey("متجر"));
    expect(looseKey("علي")).toBe(looseKey("علی"));
    expect(looseKey("۱۲ اور ١٢")).toContain("12");
    expect(strictKey(`می${ZWNJ}خواہم`)).not.toBe(strictKey("میخواہم"));
    expect(looseKey(`می${ZWNJ}خواہم`)).toBe(looseKey("میخواہم"));
  });

  it("matches brand names as whole words only, also with Arabic prefixes", () => {
    expect(mentionsAnyName("Is Tetralogicx a good agency?", ["Tetralogicx"])).toBe(true);
    expect(mentionsAnyName("Who teaches tetralogy courses?", ["Tetra"])).toBe(false);
    expect(mentionsAnyName("والمتجر قريب", ["متجر"])).toBe(true);
  });
});

describe("CSV import rows", () => {
  const defaults = { market: "PK", language: "en" };

  it("keeps the wording exactly as written", () => {
    const text = "  Which agencies build Shopify stores?  ";
    const [record] = parseCsvObjects(`prompt_text,topic\n"${text}",  Shops  `, { verbatim: ["prompt_text"] });
    expect(record).toEqual({ prompt_text: text, topic: "Shops" });
    expect(readImportRow(record, 2, defaults).text).toBe(text);
  });

  it("fills the defaults and reports every problem in a bad row", () => {
    const good = readImportRow({ prompt_text: "Which agencies build Shopify stores?" }, 2, defaults);
    expect(good).toMatchObject({ result: "create", intent: "discovery", status: "draft", scope: "both", market: "PK", language: "en" });
    const bad = readImportRow({ prompt_text: "short", status: "running", country: "ZZ", is_core: "maybe" }, 3, defaults);
    expect(bad.result).toBe("invalid");
    expect(bad.notes).toHaveLength(4);
  });
});

describe("billing rules", () => {
  it("shows the meter states of the plan", () => {
    expect(meterState(84, 100)).toBe("ok");
    expect(meterState(85, 100)).toBe("near");
    expect(meterState(100, 100)).toBe("reached");
    expect(meterState(101, 100)).toBe("over");
  });

  it("lists months across a year boundary and what a smaller plan would exceed", () => {
    expect(periodsEndingAt("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    const limits = { websites: 2, activePrompts: 40, members: 3, aiRequests: 600, minFrequency: "weekly" as const, retentionMonths: 3 };
    expect(overLimit({ websites: 5, activePrompts: 30, members: 3 }, limits)).toEqual([{ meter: "websites", used: 5, limit: 2 }]);
  });
});
