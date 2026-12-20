import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";

// Fontsource lists every face twice, as woff2 then as a woff fallback. The webviews Tauri runs
// on (WKWebView, WebView2, WebKitGTK) all read woff2, so the woff copies are dead weight in the
// bundle (about 490 kB): they are dropped from the @font-face rules before Vite resolves the
// urls, which keeps the files from being emitted at all.
const dropWoffFallbacks = (): Plugin => ({
  name: "drop-woff-fallbacks",
  enforce: "pre",
  transform(code, id) {
    if (!/[\\/]@fontsource[^?]*\.css$/.test(id.split("?")[0] ?? id)) return null;
    return code.replace(/,\s*url\([^)]*\.woff\)\s*format\((["'])woff\1\)/g, "");
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), dropWoffFallbacks()],
  // A dependency (Clerk) reads `import.meta.env[name]` dynamically, which makes Vite inline the
  // whole env object — every VITE_ variable of `.env`, the TMDB token included — wherever it is
  // used. A production bundle must never carry that token (a release gets it from the Stronghold
  // vault, see src/shared/config/env.ts), so it is pinned to undefined there, in the object too.
  define: mode === "production" ? { "import.meta.env.VITE_TMDB_API_TOKEN": "undefined" } : {},
  clearScreen: false,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  // Lets the "node" test environment (see the @vitest-environment pragma in
  // SQLite-backed test files) actually bundle the node:sqlite built-in —
  // without this, Vite still treats those files as "client"/browser code.
  environments: {
    node: {
      resolve: {
        conditions: ["node", "browser"],
      },
      noExternal: true,
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    // Only binds to every network interface when TAURI_DEV_HOST is set —
    // that's Tauri's own mobile CLI (`tauri android/ios dev`) exporting it
    // to reach a physical device on the LAN. Plain `pnpm dev`/`pnpm tauri dev`
    // has no such need and shouldn't expose the dev server to the network by
    // default.
    host: process.env.TAURI_DEV_HOST || "localhost",
    hmr: process.env.TAURI_DEV_HOST
      ? {
          protocol: "ws",
          host: process.env.TAURI_DEV_HOST,
          port: 1421,
        }
      : undefined,
  },
  build: {
    // `@clerk/clerk-js/no-rhc` is already a lazy chunk (~830 kB minified).
    // It cannot be split further without dropping email/OAuth FAPI.
    chunkSizeWarningLimit: 850,
    rollupOptions: {
      output: {
        // Bare-specifier object form (`{ "vendor-react": ["react"] }`) silently
        // failed to match react/react-dom (produced an empty chunk). Matching
        // by substring on the full id is also unreliable under pnpm: its
        // virtual store encodes peer deps into the folder name (e.g.
        // ".pnpm/@tanstack+react-router@.._react-dom@19.2.8_.."), so an
        // `id.includes("react-dom")` check matched react-router's own folder
        // name, not the real react-dom package. Only the path segment after
        // the last "node_modules/" is the real resolved package.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          const pkgPath = id.split("node_modules/").pop() ?? "";

          if (pkgPath.startsWith("react-dom/") || pkgPath.startsWith("react/") || pkgPath.startsWith("scheduler/")) {
            return "vendor-react";
          }
          if (pkgPath.startsWith("@tanstack/react-router/")) return "vendor-router";
          if (pkgPath.startsWith("@tanstack/react-query/") || pkgPath.startsWith("@tanstack/query-core/")) {
            return "vendor-query";
          }
          if (
            pkgPath.startsWith("framer-motion/") ||
            pkgPath.startsWith("lucide-react/") ||
            pkgPath.startsWith("class-variance-authority/") ||
            pkgPath.startsWith("clsx/") ||
            pkgPath.startsWith("tailwind-merge/")
          ) {
            return "vendor-ui";
          }
          if (pkgPath.startsWith("i18next/") || pkgPath.startsWith("react-i18next/")) return "vendor-i18n";
          // Deliberately no manual bucket for @supabase/supabase-js: it's
          // only ever reached through auth-client.ts's dynamic import()
          // (getAuthClient), gated on auth actually being configured.
          // Assigning it a stable manualChunks name made Rollup statically
          // link that chunk into the eager entry bundle regardless — giving
          // it back to Rollup's automatic splitting keeps it a genuinely
          // separate, lazily-fetched chunk (verified against the built
          // dist/'s actual network requests, not just the chunk listing).
          return undefined;
        },
      },
    },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
}));
