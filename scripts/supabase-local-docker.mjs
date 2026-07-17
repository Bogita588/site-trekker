import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { root } from "./supabase-cli-env.mjs";

const configPath = resolve(root, "supabase/config.toml");

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readSupabaseConfig() {
  return readFileSync(configPath, "utf8");
}

export function readSupabaseConfigValue(key, fallback) {
  try {
    const config = readSupabaseConfig();
    const match = config.match(new RegExp(`^\\s*${escapeRegExp(key)}\\s*=\\s*"([^"]+)"`, "m"));
    return match ? match[1] : fallback;
  } catch {
    return fallback;
  }
}

export function readSupabaseConfigPort(section, key, fallback) {
  try {
    const config = readSupabaseConfig();
    const sectionMatch = config.match(
      new RegExp(`\\[${escapeRegExp(section)}\\]([\\s\\S]*?)(?=\\n\\[|$)`),
    );
    if (!sectionMatch) return fallback;
    const keyMatch = sectionMatch[1].match(new RegExp(`^\\s*${key}\\s*=\\s*(\\d+)`, "m"));
    return keyMatch ? Number(keyMatch[1]) : fallback;
  } catch {
    return fallback;
  }
}

export function getLocalSupabaseConfig() {
  return {
    projectId: readSupabaseConfigValue("project_id", "local"),
    apiPort: readSupabaseConfigPort("api", "port", 54321),
    dbPort: readSupabaseConfigPort("db", "port", 54322),
    studioPort: readSupabaseConfigPort("studio", "port", 54323),
    inbucketPort: readSupabaseConfigPort("inbucket", "port", 54324),
  };
}

export function dockerContainerName(service, projectId) {
  return `supabase_${service}_${projectId}`;
}

function runDocker(args) {
  return execFileSync("docker", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function assertContainerExists(name) {
  runDocker(["inspect", name]);
}

export function isDockerContainerRunning(name) {
  try {
    return runDocker(["inspect", "--format", "{{.State.Running}}", name]).trim() === "true";
  } catch {
    return false;
  }
}

export function isLocalSupabaseStackRunning() {
  const { projectId } = getLocalSupabaseConfig();
  return ["db", "kong", "auth", "rest"].every((service) =>
    isDockerContainerRunning(dockerContainerName(service, projectId)),
  );
}

export function getDockerKongKeys(projectId) {
  const kongConfig = runDocker([
    "exec",
    dockerContainerName("kong", projectId),
    "cat",
    "/home/kong/kong.yml",
  ]);
  const publishableKey = kongConfig.match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0];
  const secretKey = kongConfig.match(/sb_secret_[A-Za-z0-9_-]+/)?.[0];

  if (!publishableKey || !secretKey) {
    throw new Error(
      `Could not read local Supabase keys from ${dockerContainerName("kong", projectId)}.`,
    );
  }

  return { publishableKey, secretKey };
}

export function getDockerStatusEnv() {
  const localConfig = getLocalSupabaseConfig();

  assertContainerExists(dockerContainerName("db", localConfig.projectId));
  assertContainerExists(dockerContainerName("kong", localConfig.projectId));

  const { publishableKey, secretKey } = getDockerKongKeys(localConfig.projectId);
  const supabaseUrl = `http://127.0.0.1:${localConfig.apiPort}`;
  const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${localConfig.dbPort}/postgres`;

  return new Map([
    ["SUPABASE_URL", supabaseUrl],
    ["API_URL", supabaseUrl],
    ["SUPABASE_ANON_KEY", publishableKey],
    ["SUPABASE_PUBLISHABLE_KEY", publishableKey],
    ["ANON_KEY", publishableKey],
    ["SUPABASE_SERVICE_ROLE_KEY", secretKey],
    ["SUPABASE_SECRET_KEY", secretKey],
    ["SERVICE_ROLE_KEY", secretKey],
    ["DATABASE_URL", databaseUrl],
    ["VITE_SUPABASE_PROJECT_ID", localConfig.projectId],
  ]);
}

export function formatDockerStatus() {
  const localConfig = getLocalSupabaseConfig();
  const containerOutput = runDocker([
    "ps",
    "-a",
    "--filter",
    `name=supabase_.*_${localConfig.projectId}`,
    "--format",
    "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}",
  ]).trim();

  return [
    `Local Supabase Docker stack: ${localConfig.projectId}`,
    `API URL: http://127.0.0.1:${localConfig.apiPort}`,
    `Database URL: postgresql://postgres:postgres@127.0.0.1:${localConfig.dbPort}/postgres`,
    `Studio URL: http://127.0.0.1:${localConfig.studioPort}`,
    `Inbucket URL: http://127.0.0.1:${localConfig.inbucketPort}`,
    "",
    containerOutput || "No matching Supabase containers found.",
  ].join("\n");
}
