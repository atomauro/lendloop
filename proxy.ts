import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

const configured =
  !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && !!process.env.CLERK_SECRET_KEY;

const withClerk = clerkMiddleware({
  signInUrl: "/sign-in",
  signUpUrl: "/sign-up",
});

// Without Clerk keys (for example a fresh clone before setup) the public page still
// renders and explains what to configure, instead of failing every request.
export default function proxy(req: NextRequest, event: NextFetchEvent) {
  if (!configured) return NextResponse.next();
  return withClerk(req, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
