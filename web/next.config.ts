import type { NextConfig } from 'next';

const config: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite'],
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST || '.next', // browser tests build beside the normal app
  agentRules: false,
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: '4mb' } }, // long pasted transcripts; Vercel stops at 4.5 MB
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        // YouTube's player refuses to load without the site's address
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
      ],
    },
  ],
};

export default config;
