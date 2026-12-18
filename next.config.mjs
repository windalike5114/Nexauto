/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXAUTO_BUILD_DIR || '.next',
  typedRoutes: true,
  // Canonicals and robots must be available in the initial HTML head for every crawler.
  htmlLimitedBots: /.*/,
  outputFileTracingRoot: process.cwd(),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**"
      }
    ]
  }
};

export default nextConfig;
