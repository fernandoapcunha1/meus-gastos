import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 50_000_000 });
const files = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split("\0").filter(Boolean);

const forbiddenFile = /(^|\/)\.env(\.(?!example$)[^/]*)?$|\.(db|sqlite|csv|ofx|pem|key)$/i;
const secretLine = /(PLUGGY_CLIENT_(ID|SECRET)|PLUGGY_ITEM_IDS|API_TOKEN)[ \t]*=[ \t]*["']?[A-Za-z0-9-]{8,}/;

const problems = [];
for (const file of files) {
  if (forbiddenFile.test(file)) problems.push(`${file}: tipo de arquivo proibido`);
  else if (secretLine.test(git("show", `:${file}`))) problems.push(`${file}: parece conter uma credencial`);
}

if (problems.length) {
  console.error("Commit bloqueado:\n  " + problems.join("\n  "));
  process.exit(1);
}
