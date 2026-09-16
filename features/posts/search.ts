export type SearchSort = "relevance" | "latest";

export interface SearchPostsParams {
  q: string;
  category?: string;
  sort?: SearchSort;
  limit: number;
  searchAfter?: (string | number)[];
}

interface RawHit {
  _id: string;
  sort?: (string | number)[];
}

export interface PostSearchClient {
  search(req: {
    index: string;
    body: unknown;
  }): Promise<{ body: { hits?: { hits?: RawHit[] } } }>;
}

export function buildSearchQuery(
  p: SearchPostsParams,
): Record<string, unknown> {
  const filter: unknown[] = [{ term: { status: "PUBLISHED" } }];
  if (p.category) filter.push({ term: { category_slug: p.category } });
  const sort =
    p.sort === "latest"
      ? [{ created_at: "desc" }, { post_id: "desc" }]
      : [{ _score: "desc" }, { created_at: "desc" }, { post_id: "desc" }];
  const body: Record<string, unknown> = {
    size: p.limit + 1,
    track_total_hits: false,
    query: {
      bool: {
        must: [
          {
            multi_match: {
              query: p.q,
              fields: ["title^4", "body"],
              type: "best_fields",
            },
          },
        ],
        filter,
      },
    },
    sort,
  };
  if (p.searchAfter?.length) body.search_after = p.searchAfter;
  return body;
}

export async function searchPostIds(
  client: PostSearchClient,
  index: string,
  params: SearchPostsParams,
): Promise<{ ids: string[]; nextSort: (string | number)[] | null }> {
  const res = await client.search({
    index,
    body: buildSearchQuery(params),
  });
  const hits = res.body?.hits?.hits ?? [];
  const page = hits.slice(0, params.limit);
  const last = page[page.length - 1];
  return {
    ids: page.map((h) => h._id),
    nextSort:
      hits.length > params.limit && last?.sort ? [...last.sort] : null,
  };
}
