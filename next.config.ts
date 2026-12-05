import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack(config, { isServer, webpack }) {
    // Share the SQLite assets with the Vite-based local practice environment.
    config.module.rules.push(
      { resourceQuery: /\braw\b/, type: "asset/source" },
      { resourceQuery: /\burl\b/, type: "asset/resource" },
    );
    if (!isServer) {
      // sql.js includes guarded Node branches; browsers use fetch for its WASM.
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, zlib: false };
      // just-bash bundles gzip helpers, but our browser command allowlist excludes them.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(
          /^node:zlib$/,
          (resource: { request: string }) => {
            resource.request = "zlib";
          },
        ),
      );
    }
    return config;
  },
};

export default nextConfig;
