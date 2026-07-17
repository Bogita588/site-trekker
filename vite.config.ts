import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => {
  const publicEnvPrefixes = ["VITE_", "NEXT_PUBLIC_"];
  const serverEnv = loadEnv(mode, process.cwd(), "");
  const loadedEnv = loadEnv(mode, process.cwd(), publicEnvPrefixes);
  Object.entries(serverEnv).forEach(([key, value]) => {
    if (process.env[key] === undefined) process.env[key] = value;
  });
  const envDefine = Object.fromEntries(
    Object.entries(loadedEnv).map(([key, value]) => [
      `import.meta.env.${key}`,
      JSON.stringify(value),
    ]),
  );

  return {
    envPrefix: publicEnvPrefixes,
    server: { host: "::", port: 8080 },
    css: { transformer: "lightningcss" },
    define: envDefine,
    resolve: {
      alias: {
        "@": `${process.cwd()}/src`,
      },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    plugins: [
      tailwindcss(),
      tsconfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        importProtection: {
          behavior: "error",
          client: {
            files: ["**/server/**"],
            specifiers: ["server-only"],
          },
        },
        server: { entry: "server" },
      }),
      nitro(),
      react(),
    ],
  };
});
