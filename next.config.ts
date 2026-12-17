import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App totalmente dinâmico (dados por inscrição); não usamos Cache Components.
  serverExternalPackages: ["exceljs", "nodemailer", "unpdf"],
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
