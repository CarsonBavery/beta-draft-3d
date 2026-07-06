/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    '@betadraft3d/types',
    '@betadraft3d/ui-core',
    '@betadraft3d/api-client',
  ],
  async rewrites() {
    // Proxy Go API through Next.js so auth cookies are same-origin (localhost:3000).
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:8080/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
