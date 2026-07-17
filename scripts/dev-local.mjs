import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { root, supabaseBin, supabaseCliEnv } from "./supabase-cli-env.mjs";
import { getLocalSupabaseConfig, isLocalSupabaseStackRunning } from "./supabase-local-docker.mjs";

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: command === supabaseBin() ? supabaseCliEnv() : process.env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function commandExists(command) {
  const probe = spawnSync(command, ["--version"], {
    cwd: root,
    env: command === supabaseBin() ? supabaseCliEnv() : process.env,
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  return probe.status === 0;
}

const supabaseCommand = supabaseBin();
const localConfig = getLocalSupabaseConfig();

if (!commandExists(supabaseCommand)) {
  console.error(
    [
      "Supabase CLI is required for local Docker development.",
      "Install it, then run npm run dev again.",
      "Docs: https://supabase.com/docs/guides/local-development/cli/getting-started",
    ].join("\n"),
  );
  process.exit(1);
}

if (isLocalSupabaseStackRunning()) {
  console.log(`Using local Supabase Docker stack ${localConfig.projectId}...`);
} else {
  console.log("Starting local Supabase Docker stack...");
  run(supabaseCommand, ["start"]);
}

console.log("Writing local development environment...");
run("node", ["scripts/write-local-supabase-env.mjs"]);

const envFile = resolve(root, ".env.development.local");
if (!existsSync(envFile)) {
  console.error(`Expected ${envFile} to exist after npm run db:env.`);
  process.exit(1);
}

console.log("Starting Site Trekker on localhost...");
const child = spawn("vite", ["dev", "--mode", "development"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
