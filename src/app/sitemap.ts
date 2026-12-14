import { SITE_URL } from "@/lib/site-url";
import type { MetadataRoute } from "next";
import { getCategories, getPublishedPosts } from "@/lib/queries";

// Regenerated at most once an hour instead of on every request.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_URL;
  const [posts, categories] = await Promise.all([getPublishedPosts(), getCategories()]);
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/blog`, changeFrequency: "weekly" },
    ...categories.map((c) => ({ url: `${base}/${c.slug}` })),
    ...posts.map((p) => ({ url: `${base}/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
