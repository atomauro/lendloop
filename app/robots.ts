import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/board"],
      disallow: ["/sign-in", "/sign-up", "/api/"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
