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
  webpack(config, { isServer }) {
    // The DICOM viewer's image decoders (Cornerstone codecs) are Emscripten
    // builds: their Node.js branches are never used in the browser, and their
    // WebAssembly files are served as separate assets.
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false };
    }
    config.module.rules.push({ test: /\.wasm$/, type: "asset/resource" });
    return config;
  },
};

export default nextConfig;
