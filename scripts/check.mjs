// Syntax-checks every JavaScript file, so new modules cannot be left out by accident.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const files = ["server.mjs", ...["src", "scripts", "test"].flatMap(folder =>
  readdirSync(join(root, folder), { recursive: true }).filter(name => /\.m?js$/.test(name)).map(name => join(folder, name)))];
let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ["--check", join(root, file)], { stdio: ["ignore", "ignore", "inherit"] });
  } catch {
    failed += 1;
    console.error(`Syntax check failed: ${file}`);
  }
}
console.log(`${files.length - failed} of ${files.length} files passed the syntax check.`);
process.exitCode = failed ? 1 : 0;
