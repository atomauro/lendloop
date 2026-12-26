import type { AuthConfig } from "convex/server";

// Clerk issues the JWTs. Set CLERK_JWT_ISSUER_DOMAIN on the Convex deployment
// (the "Frontend API URL" from the Clerk dashboard, e.g. https://<slug>.clerk.accounts.dev).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
