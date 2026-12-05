import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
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
          if (norm.includes("/node_modules/three/")) {
            return "vendor-three";
          }
          if (
            norm.includes("/node_modules/react/") ||
            norm.includes("/node_modules/react-dom/") ||
            norm.includes("/node_modules/scheduler/") ||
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
