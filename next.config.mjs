/** @type {import('next').NextConfig} */
const isProd = process.env.NODE_ENV === "production";

// Jam (listen together) talks to this deployment's Supabase Realtime project, if configured.
let supabaseOrigins = "";
try {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (raw) {
    const { host } = new URL(raw);
    supabaseOrigins = ` https://${host} wss://${host}`;
  }
} catch {
  supabaseOrigins = "";
}

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://www.youtube.com https://s.ytimg.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: data: https:",
  `connect-src 'self' http://ipc.localhost https://ipc.localhost ipc:${isProd ? "" : " ws: wss: http://localhost:* http://127.0.0.1:*"} https://api.audius.co https://*.audius.co https://lrclib.net https://sponsor.ajay.app https://music.youtube.com https://www.youtube.com https://api.github.com${supabaseOrigins}`,
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : [])
];

const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload"
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff"
  },
  {
    key: "X-Frame-Options",
    value: "DENY"
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin"
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin-allow-popups"
  },
  {
    key: "X-Permitted-Cross-Domain-Policies",
    value: "none"
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "off"
  },
  {
    key: "Content-Security-Policy",
    value: cspDirectives.join("; ")
  }
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders
      },
      {
        source: "/api/(.*)",
        headers: [
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-origin"
          }
        ]
      },
      {
        source: "/api/auth/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, private, max-age=0"
          }
        ]
      }
    ];
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "i9.ytimg.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "yt3.ggpht.com" },
      { protocol: "https", hostname: "yt3.googleusercontent.com" }
    ]
  }
};

export default nextConfig;
