/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@incidentiq/shared', '@incidentiq/validation'],
};

export default nextConfig;
