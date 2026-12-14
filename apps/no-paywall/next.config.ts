import type { NextConfig } from 'next';
import { APP_PATH } from './lib/routes';

const config: NextConfig = {
  basePath: APP_PATH,
  turbopack: { root: process.cwd() },
  async redirects() {
    return [
      { source: '/', destination: APP_PATH, permanent: true, basePath: false },
      { source: '/artivle-paywall-remover/:path*', destination: APP_PATH + '/:path*', permanent: true, basePath: false },
    ];
  },
};
export default config;
