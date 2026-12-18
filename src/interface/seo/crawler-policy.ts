import type { MetadataRoute } from 'next';

const privatePaths = ['/admin', '/api', '/account', '/auth', '/cart', '/checkout', '/tracking'];

// Search and user-requested retrieval share the public-site boundary. Training is separate.
export function publicCrawlerRules(): MetadataRoute.Robots['rules'] {
  return [
    {
      userAgent: ['GPTBot', 'CCBot', 'ClaudeBot', 'Claude-Web', 'Bytespider', 'Amazonbot'],
      disallow: '/',
    },
    {
      userAgent: [
        'OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot',
        'ChatGPT-User', 'Perplexity-User', 'Claude-User',
      ],
      allow: '/',
      disallow: privatePaths,
    },
    { userAgent: '*', allow: '/', disallow: privatePaths },
  ];
}
