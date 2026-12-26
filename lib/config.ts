export const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
export const clerkConfigured = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
export const backendConfigured = !!convexUrl && clerkConfigured;
