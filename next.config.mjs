/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Keep jsdom out of the Next bundle so the analyze route loads it from node_modules.
    serverComponentsExternalPackages: ["jsdom"],
  },
};

export default nextConfig;
