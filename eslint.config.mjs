import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Folder boundaries between frontend and backend (docs/backend/backend-plan.md, sections 3.3 and 4).
// Imports are matched by their text, which covers both "@/…" and relative paths.
// This checks `import` and `export … from`, not `import()`.
const into = (...folders) =>
  `^(@/|(\\.\\.?/)+(.*/)?)(${folders.join("|")})(/|$)`;
const ban = (regex, message) => ({ regex, message });
const boundary = (files, ...patterns) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }] },
});

const screenFolders = ["app", "frontend"];
const framework = "^(react|react-dom|next)(/|$)";

const backendBans = [
  ban(
    into(...screenFolders),
    "Backend code must not import pages or frontend code.",
  ),
  ban(into("workers"), "Shared backend code must not import the Jobs Worker."),
];
const sharedBans = [
  ban(
    into(...screenFolders),
    "Shared code must not import pages or frontend code.",
  ),
  ban(
    into("backend", "workers"),
    "Shared code reaches the browser, so it must not import backend code.",
  ),
  ban(framework, "Shared code must not depend on React or Next.js."),
];

const folderBoundaries = [
  boundary(
    ["src/frontend/**"],
    ban(
      into("backend", "workers"),
      "Frontend code must not import backend code. Share rules and data shapes in src/shared.",
    ),
  ),
  boundary(
    ["src/app/**"],
    ban(into("workers"), "The web app must not import the Jobs Worker."),
    ban(
      into("backend/db"),
      "Reach the database through src/backend/next or src/backend/modules.",
    ),
  ),
  boundary(
    ["src/backend/**"],
    ...backendBans,
    ban("^next(/|$)", "Only src/backend/next may import Next.js."),
    ban(
      "^(@/backend/next|(\\.\\.?/)+(.*/)?next)(/|$)",
      "Jobs has no Next.js, so only the web app may import src/backend/next.",
    ),
  ),
  // Must come after the src/backend rule: it replaces it for this folder.
  boundary(["src/backend/next/**"], ...backendBans),
  boundary(["src/shared/**"], ...sharedBans),
  boundary(
    ["workers/**"],
    ban(
      into(...screenFolders),
      "The Jobs Worker must not import pages or frontend code.",
    ),
    ban(framework, "The Jobs Worker has no React or Next.js."),
    ban(
      into("backend/next"),
      "src/backend/next needs Next.js, which the Jobs Worker does not have.",
    ),
  ),
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...folderBoundaries,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    ".open-next/**",
    "**/.wrangler/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
