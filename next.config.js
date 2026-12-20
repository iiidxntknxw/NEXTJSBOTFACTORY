/** @type {import('next').NextConfig} */
const nextConfig = {
    transpilePackages: ['three'],
    compress: true,
    poweredByHeader: false,
    reactStrictMode: true,
    experimental: {
        optimizePackageImports: [
            'gsap',
            '@gsap/react',
            '@react-three/drei',
            '@react-three/fiber',
            'lenis',
        ],
    },
    images: {
        formats: ['image/avif', 'image/webp'],
        minimumCacheTTL: 60 * 60 * 24 * 30,
    },
    // Старый маркетинговый сайт переехал на botfactory.by. На поддомене бота остаются
    // админка (Mini App), API, вебхук и cron рассылок, поэтому редиректы только для
    // страниц старого сайта и только на этом хосте.
    async redirects() {
        const botHost = [{ type: 'host', value: 'bot.botfactory.by' }];
        return [
            ['/', '/'],
            ['/services', '/services'],
            ['/services/:slug', '/services/:slug'],
            ['/contact', '/contact'],
            ['/privacy', '/privacy'],
            ['/llms.txt', '/llms.txt'],
            ['/llms-full.txt', '/llms.txt'],
        ].map(([source, destination]) => ({
            source,
            destination: `https://botfactory.by${destination}`,
            has: botHost,
            permanent: true,
        }));
    },
    async headers() {
        const securityHeaders = [
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
            {
                key: 'Permissions-Policy',
                value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
            },
            {
                key: 'Strict-Transport-Security',
                value: 'max-age=63072000; includeSubDomains; preload',
            },
        ];

        return [
            {
                source: '/:path*',
                headers: securityHeaders,
            },
            {
                source: '/:path*',
                has: [{ type: 'host', value: 'bot.botfactory.by' }],
                headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
            },
        ];
    },
};

module.exports = nextConfig;
