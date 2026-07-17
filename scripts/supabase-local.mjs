import { spawnSync } from "node:child_process";
import { root, supabaseBin, supabaseCliEnv } from "./supabase-cli-env.mjs";
import {
  formatDockerStatus,
  getLocalSupabaseConfig,
  isLocalSupabaseStackRunning,
} from "./supabase-local-docker.mjs";

const args = process.argv.slice(2);

if (args.length === 0) {
  console.error("Usage: node scripts/supabase-local.mjs <supabase args...>");
  process.exit(1);
}

const isStatus = args[0] === "status";
if (args.length === 1 && args[0] === "start" && isLocalSupabaseStackRunning()) {
  const { projectId } = getLocalSupabaseConfig();
  console.log(`Local Supabase Docker stack ${projectId} is already running.`);
  process.exit(0);
}

const result = spawnSync(supabaseBin(), args, {
  cwd: root,
  env: supabaseCliEnv(),
  encoding: isStatus ? "utf8" : undefined,
  stdio: isStatus ? "pipe" : "inherit",
  shell: process.platform === "win32",
});

if (isStatus) {
  if (result.status === 0) {
    process.stdout.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
    process.exit(0);
  }

  process.stderr.write("Supabase CLI status failed; reading the Docker stack directly.\n");
  if (process.env.SUPABASE_LOCAL_DEBUG === "1") {
    process.stderr.write(result.stderr ?? "");
  }

  try {
    console.log(formatDockerStatus());
    process.exit(0);
  } catch (error) {
    console.error(error.message);
  }
}

process.exit(result.status ?? 1);
