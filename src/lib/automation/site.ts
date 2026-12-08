/**
 * Site adapter for the automation API: how autocleaningkit.com stores articles and products.
 * The routes and rules are in ./handler.ts, which is the same in every site.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "../../db";
import { posts as postTable, products as productTable, categories } from "../../db/schema";
import {
  AutomationError,
  iso,
  type AutomationPost,
  type AutomationProduct,
  type DraftInput,
  type SiteAdapter,
} from "./handler";

const T = postTable;
type Row = typeof T.$inferSelect;

const database = () => db;

/** Markdown bodies are stored as sent; the site renders Markdown without raw HTML. */
const clean = (body: string) => body;

function toPost(r: Row, withBody = false): AutomationPost {
  return {
    id: String(r.id),
    slug: r.slug,
    title: r.title,
    status: r.published ? "published" : "draft",
    path: "/" + r.slug,
    publishedAt: iso(r.publishedAt),
    updatedAt: iso(r.updatedAt),
    excerpt: r.excerpt ?? "",
    ...(withBody && { body: r.body }),
  };
}

const isArticle = undefined;

// Products on this site belong to one article and are shown on it automatically, in order.
const P = productTable;
const toProduct = (p: { id: number; name: string; url: string | null }): AutomationProduct => ({
  id: String(p.id), name: p.name, url: p.url ?? "", embed: "",
});
const products: SiteAdapter["products"] = {
  embedExample: "",
  notes: 'Send "postSlug" with a new product. It is added to the end of that article\'s product list; nothing goes in the body.',
  async list() {
    const rows = await database().select({ id: P.id, name: P.name, url: P.url }).from(P).orderBy(P.postId, P.position);
    return rows.map(toProduct);
  },
  async create(v) {
    if (!v.postSlug) throw new AutomationError(400, '"postSlug" is required on this site.');
    const [owner] = await database().select({ id: T.id }).from(T).where(eq(T.slug, v.postSlug)).limit(1);
    if (!owner) throw new AutomationError(404, "Article not found.");
    const [last] = await database().select({ max: sql<number>`coalesce(max(${P.position}), -1)` }).from(P).where(eq(P.postId, owner.id));
    const [row] = await database().insert(P)
      .values({ postId: owner.id, position: Number(last?.max ?? -1) + 1, name: v.name, summary: v.description ?? "", url: v.url })
      .returning({ id: P.id, name: P.name, url: P.url });
    return toProduct(row);
  },
  async update(id, v) {
    const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return null;
    const [row] = await database().update(P)
      .set({
        ...(v.name !== undefined && { name: v.name }),
        ...(v.url !== undefined && { url: v.url }),
        ...(v.description !== undefined && { summary: v.description }),
      })
      .where(eq(P.id, n))
      .returning({ id: P.id, name: P.name, url: P.url });
    return row ? toProduct(row) : null;
  },
};

export const site: SiteAdapter = {
  site: "autocleaningkit.com",
  bodyFormat: "markdown",
  products,

  async listPosts({ status, limit, offset }) {
    const byStatus = status === "published" ? eq(T.published, true) : status === "draft" ? eq(T.published, false) : undefined;
    const rows = await database()
      .select()
      .from(T)
      .where(and(isArticle, byStatus))
      .orderBy(desc(T.publishedAt), T.slug)
      .limit(limit)
      .offset(offset);
    return rows.map((r) => toPost(r));
  },

  async getPost(slug) {
    const [row] = await database().select().from(T).where(and(isArticle, eq(T.slug, slug))).limit(1);
    return row ? toPost(row, true) : null;
  },

  async updateBody(slug, body) {
    const [row] = await database()
      .update(T)
      .set({ body: clean(body), updatedAt: new Date() })
      .where(and(isArticle, eq(T.slug, slug)))
      .returning();
    return row ? toPost(row, true) : null;
  },

  async createDraft(input: DraftInput) {
    const category = input.category ?? (await database().select({ slug: categories.slug }).from(categories).limit(1))[0]?.slug;
    if (!category) throw new AutomationError(400, 'This site needs a "category" slug for a new article.');
    const [row] = await database()
      .insert(T)
      .values({ slug: input.slug, title: input.title, excerpt: input.excerpt, body: clean(input.body), categorySlug: category, published: false })
      .returning();
    return toPost(row, true);
  },

  revalidate(path) {
    if (path) revalidatePath(path);
    revalidatePath("/", "layout");
  },
};
