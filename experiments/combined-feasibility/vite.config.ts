import { defineConfig } from "vite";
export default defineConfig({
  define: { __COMBINED_LOCAL_TEST__: "false" },
  build: { target: "es2022" },
});
