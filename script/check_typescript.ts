import { execFileSync } from "node:child_process";

// Audit tracked paths, including files outside the normal ESLint discovery scope.
const paths = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const violations = paths.filter(path => /\.(?:js|jsx|mjs|cjs)$/i.test(path));
if (violations.length) {
  console.error("Tracked JavaScript files must be migrated to TypeScript:\n" + violations.join("\n"));
  process.exitCode = 1;
} else {
  console.log("TypeScript audit passed: no tracked JavaScript-family files.");
}
