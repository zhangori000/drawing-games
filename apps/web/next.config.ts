import { hostname, networkInterfaces } from 'node:os'

import type { NextConfig } from 'next'

import { devOrigins } from './src/lib/dev-origins'
import { securityHeaders } from './src/lib/security-headers'

const nextConfig: NextConfig = {
  transpilePackages: [
    '@drawing-games/drawing-model',
    '@drawing-games/game-core',
    '@drawing-games/protocol',
    '@drawing-games/word-bank',
  ],
  allowedDevOrigins: devOrigins(networkInterfaces(), hostname()),
  devIndicators: false,
  // Set here rather than in proxy.ts so pages stay static; the policy and the
  // trade-off it makes are explained in src/lib/security-headers.ts.
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders({
          development: process.env.NODE_ENV === 'development',
          realtimeUrl: process.env.NEXT_PUBLIC_REALTIME_URL,
        }),
      },
    ]
  },
}

export default nextConfig
