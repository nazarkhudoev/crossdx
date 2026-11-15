import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pg and the local file storage only ever run on the server.
  serverExternalPackages: ["pg"],
  experimental: {
    serverActions: {
      // Several medical files of up to 20 MB each can be sent in one upload.
      bodySizeLimit: "110mb",
    },
  },
};

export default nextConfig;
