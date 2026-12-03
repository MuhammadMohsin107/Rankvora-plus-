import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

// Checks the folder layout of src/ and the import rules in eslint.config.mjs.
// The example files do not need to exist.
const root = fileURLToPath(new URL("../..", import.meta.url));
const eslint = new ESLint({ cwd: root });

async function isBlocked(file: string, imported: string) {
  const [result] = await eslint.lintText(
    `import ${JSON.stringify(imported)};\n`,
    { filePath: file },
  );
  return result.messages.some((m) => m.ruleId === "no-restricted-imports");
}

const blocked: [file: string, imported: string][] = [
  ["src/frontend/features/x/a.ts", "@/backend/modules/prompts"],
  ["src/frontend/components/a.ts", "../../backend/db/client"],
  ["src/frontend/lib/a.ts", "../../../workers/jobs/src/index"],
  ["src/frontend/demo-state/a.ts", "@/backend/core/env"],
  ["src/app/a.ts", "@/backend/db/client"],
  ["src/app/a.ts", "../../workers/jobs/src/index"],
  ["src/backend/modules/x/a.ts", "next/headers"],
  ["src/backend/modules/x/a.ts", "@/frontend/components/ui/card"],
  ["src/backend/modules/x/a.ts", "@/backend/next/actor"],
  ["src/backend/modules/x/a.ts", "../../next/actor"],
  ["src/backend/next/a.ts", "@/frontend/features/prompts/text"],
  ["src/shared/domain/metrics/a.ts", "react"],
  ["src/shared/domain/metrics/a.ts", "next/navigation"],
  ["src/shared/domain/metrics/a.ts", "@/backend/core/ids"],
  ["src/shared/contracts/a.ts", "@/frontend/features/prompts/text"],
  ["src/shared/contracts/a.ts", "@/backend/db/client"],
  ["workers/jobs/src/a.ts", "@/frontend/features/prompts/text"],
  ["workers/jobs/src/a.ts", "../../../src/frontend/components/ui/card"],
  ["workers/jobs/src/a.ts", "@/backend/next/actor"],
  ["workers/jobs/src/a.ts", "next/server"],
];

const allowed: [file: string, imported: string][] = [
  ["src/frontend/features/x/a.ts", "@/shared/domain/metrics"],
  ["src/frontend/features/x/a.ts", "@/shared/contracts/prompts"],
  ["src/frontend/features/x/a.ts", "react-dom/server"],
  ["src/app/a.ts", "@/frontend/features/prompts/text"],
  ["src/app/a.ts", "@/backend/next/loaders"],
  ["src/app/api/v1/prompts/route.ts", "@/backend/http/handler"],
  ["src/backend/next/a.ts", "next/headers"],
  ["src/backend/modules/x/a.ts", "@/backend/db/client"],
  ["src/backend/modules/x/a.ts", "@/shared/domain/metrics"],
  ["src/shared/domain/metrics/a.ts", "@/shared/domain/status"],
  ["src/shared/contracts/a.ts", "@/shared/domain/status"],
  ["workers/jobs/src/a.ts", "@/backend/modules/runs"],
  ["workers/jobs/src/a.ts", "@/shared/domain/metrics"],
];

describe("folder layout", () => {
  it("keeps src/ to its four top folders", () => {
    const folders = readdirSync(new URL("../../src", import.meta.url)).sort();
    expect(folders).toEqual(["app", "backend", "frontend", "shared"]);
  });
});

describe("frontend and backend folder boundaries", () => {
  // The first lint loads the whole ESLint setup. On a cold start that can pass the normal test time limit.
  beforeAll(async () => {
    await isBlocked("src/frontend/features/x/a.ts", "@/shared/domain/metrics");
  }, 120_000);

  it.each(blocked)("blocks %s from importing %s", async (file, imported) => {
    expect(await isBlocked(file, imported)).toBe(true);
  });

  it.each(allowed)("lets %s import %s", async (file, imported) => {
    expect(await isBlocked(file, imported)).toBe(false);
  });

  it("can load the server-only guard outside Next.js", async () => {
    await expect(import("server-only")).resolves.toBeDefined();
  });
});
