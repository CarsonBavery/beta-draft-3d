import { GraphQLClient } from 'graphql-request';

// Default to the Next.js proxy path so auth cookies are included automatically.
// Override with NEXT_PUBLIC_API_URL for direct API access (e.g. server-side tooling).
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '/api/graphql';

export const apiClient = new GraphQLClient(API_URL, {
  credentials: 'include',
});
