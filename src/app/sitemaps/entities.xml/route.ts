import { getPublicEntitySitemapPaths } from "@/lib/queries/public-sitemaps";
import { publicSitemapResponse, unavailableSitemapResponse } from "@/lib/public-catalog/sitemap-response";

export async function GET() {
  try {
    return publicSitemapResponse(await getPublicEntitySitemapPaths());
  } catch {
    console.error("Public entity sitemap is temporarily unavailable");
    return unavailableSitemapResponse();
  }
}
