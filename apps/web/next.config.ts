import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@erp/shared'],
  // O lint roda na raiz do projeto (pnpm lint).
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
