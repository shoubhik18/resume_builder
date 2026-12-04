/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Keep @react-pdf/renderer off the Node SSR graph; Download runs client-side only.
  serverExternalPackages: ['@react-pdf/renderer', 'pdfjs-dist'],
  // Gemini resume parse often exceeds the default 30s rewrite proxy timeout,
  // which surfaces as a plain 500 "Internal Server Error" in the browser
  // while the API is still finishing successfully.
  experimental: {
    proxyTimeout: 300_000,
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL || 'http://127.0.0.1:4000';
    // MockMate interview service (FastAPI). Read when `next build` runs, like BACKEND_URL.
    const mockmateUrl = process.env.MOCKMATE_API_URL || 'http://127.0.0.1:8000';
    return [
      // Listed first: the general /api rule below would otherwise take these requests.
      {
        source: '/api/mockmate/:path*',
        destination: `${mockmateUrl}/api/v1/:path*`,
      },
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        // The interview room records the camera and microphone; nothing else on the site may.
        source: '/mockmate-ai/:path*',
        headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(self)' }],
      },
      {
        source: '/mediapipe/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default nextConfig;