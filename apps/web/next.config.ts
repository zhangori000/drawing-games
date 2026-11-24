import { hostname, networkInterfaces } from 'node:os'

import type { NextConfig } from 'next'

import { devOrigins } from './src/lib/dev-origins'

const nextConfig: NextConfig = {
  transpilePackages: [
    '@drawing-games/drawing-model',
    '@drawing-games/game-core',
    '@drawing-games/protocol',
    '@drawing-games/word-bank',
  ],
  allowedDevOrigins: devOrigins(networkInterfaces(), hostname()),
  devIndicators: false,
}

export default nextConfig
