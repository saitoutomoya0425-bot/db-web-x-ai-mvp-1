import { isMyFansPublicEnabled } from "@/lib/myfans/public-feature";
import { getPublicCreatorSitemapPaths } from "@/lib/queries/public-sitemaps";
import { publicSitemapResponse, unavailableSitemapResponse } from "@/lib/public-catalog/sitemap-response";

export async function GET() {
  if (!isMyFansPublicEnabled()) return new Response("Not found", { status: 404 });
  try {
    return publicSitemapResponse(await getPublicCreatorSitemapPaths());
  } catch {
    console.error("Public creator sitemap is temporarily unavailable");
    return unavailableSitemapResponse();
  }
}
