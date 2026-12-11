/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next 14 gates the root instrumentation.js hook behind this flag. Without it
  // the file is ignored and unhandled promise rejections stay silent.
  experimental: {
    instrumentationHook: true,
  },
};

module.exports = nextConfig;
