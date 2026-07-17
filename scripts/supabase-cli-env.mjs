import { mkdirSync } from "node:fs";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("..", import.meta.url));

export function supabaseBin() {
  const localBin = resolve(
    root,
    process.platform === "win32" ? "node_modules/.bin/supabase.cmd" : "node_modules/.bin/supabase",
  );

  return existsSync(localBin) ? localBin : "supabase";
}

export function supabaseCliEnv() {
  const localHome = resolve(root, ".local/supabase-cli-home");
  const localConfig = resolve(root, ".local/supabase-cli-config");
  const localCache = resolve(root, ".local/supabase-cli-cache");
  const localState = resolve(root, ".local/supabase-cli-state");

  [localHome, localConfig, localCache, localState].forEach((dir) => {
    mkdirSync(dir, { recursive: true });
  });

  return {
    ...process.env,
    HOME: localHome,
    USERPROFILE: localHome,
    XDG_CONFIG_HOME: localConfig,
    XDG_CACHE_HOME: localCache,
    XDG_STATE_HOME: localState,
    SUPABASE_TELEMETRY_DISABLED: "1",
  };
}
