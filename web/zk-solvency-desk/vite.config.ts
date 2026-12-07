import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing") &&
            !dep.includes("three-postprocessing")
        );
      },
    },
    rollupOptions: {
      output: {
        chunkFileNames(chunkInfo) {
          if (chunkInfo.name === "WorkbenchDeepSuite") {
            return "assets/workbench-deep-[hash].js";
          }
          return "assets/[name]-[hash].js";
        },
        manualChunks(id) {
          const norm = id.split("\\").join("/");
          if (
            norm.includes("/node_modules/three/examples/jsm/postprocessing/") ||
            norm.includes("/node_modules/postprocessing/")
          ) {
            return "three-postprocessing";
          }
          if (norm.includes("/node_modules/three/")) {
            return "vendor-three";
          }
          if (
            norm.includes("/node_modules/react/") ||
            norm.includes("/node_modules/react-dom/") ||
            norm.includes("/node_modules/scheduler/") ||
            norm.includes("vite/preload-helper") ||
            id.includes("preload-helper")
          ) {
            return "vendor-react";
          }
          return undefined;
        },
      },
    },
  },
});
