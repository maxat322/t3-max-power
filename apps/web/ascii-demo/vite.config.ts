import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [
    tailwindcss(),
    {
      name: "offline-demo",
      transformIndexHtml(html, { bundle }) {
        if (!bundle) return html;
        for (const [file, output] of Object.entries(bundle)) {
          if (output.type === "chunk" && output.isEntry) {
            html = html.replace(
              /<script [^>]+src="[^"]+"><\/script>/,
              () =>
                `<script type="module">${output.code.replaceAll("</script", "<\\/script")}</script>`,
            );
          } else if (file.endsWith(".css") && output.type === "asset") {
            html = html.replace(
              /<link rel="stylesheet" [^>]+>/,
              () => `<style>${output.source}</style>`,
            );
          }
        }
        return html;
      },
    },
  ],
  resolve: { alias: { "~/lib/utils": import.meta.dirname + "/classes.ts" } },
  build: {
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
