import { defineConfig } from "vite";

// base "./" makes the built bundle host-agnostic: it works from a local
// file server, GitHub Pages subpath, Netlify, or anywhere else without
// rebuilding. Flip to an absolute base only if a host ever requires it.
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
  },
  // Tauri's dev window loads a fixed URL, so the port must not drift.
  // strictPort makes Vite fail loudly instead of hopping ports if 5173 is taken.
  server: {
    port: 5173,
    strictPort: true,
  },
  // Don't let Vite wipe the terminal — keep Tauri/Rust build errors visible.
  clearScreen: false,
});
