export type SearchSort = "relevance" | "latest";

export interface SearchPostsParams {
  q: string;
  category?: string;
  sort?: SearchSort;
  limit: number;
  searchAfter?: (string | number)[];
}

export interface SearchHighlight {
  title?: string[];
  body?: string[];
}

interface RawHit {
  _id: string;
  sort?: (string | number)[];
  highlight?: Record<string, string[]>;
  _source?: { title?: string };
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
    highlight: {
      pre_tags: ["<mark>"],
      post_tags: ["</mark>"],
      fields: {
        title: { number_of_fragments: 0 },
        body: { fragment_size: 120, number_of_fragments: 2 },
      },
    },
    sort,
  };
  if (p.searchAfter?.length) body.search_after = p.searchAfter;
  return body;
}

// fragment는 <mark>/<\/mark> 구분자 외 태그를 제거해 내려준다.
// API 소비자가 innerHTML로 렌더해도 사용자 입력 태그가 살아남지 않도록 한다.
function sanitizeFragment(f: string): string {
  return f.replace(/<(?!\/?mark>)[^<>]*>/g, "");
}

export async function searchPostIds(
  client: PostSearchClient,
  index: string,
  params: SearchPostsParams,
): Promise<{
  ids: string[];
  nextSort: (string | number)[] | null;
  highlights: Record<string, SearchHighlight>;
}> {
  const res = await client.search({
    index,
    body: buildSearchQuery(params),
  });
  const hits = res.body?.hits?.hits ?? [];
  const page = hits.slice(0, params.limit);
  const last = page[page.length - 1];
  const highlights: Record<string, SearchHighlight> = {};
  for (const h of page) {
    if (h.highlight) {
      highlights[h._id] = {
        title: h.highlight.title?.map(sanitizeFragment),
        body: h.highlight.body?.map(sanitizeFragment),
      };
    }
  }
  return {
    ids: page.map((h) => h._id),
    nextSort:
      hits.length > params.limit && last?.sort ? [...last.sort] : null,
    highlights,
  };
}

export interface SuggestPostsParams {
  q: string;
  category?: string;
  limit: number;
}

export function buildSuggestQuery(
  p: SuggestPostsParams,
): Record<string, unknown> {
  const filter: unknown[] = [{ term: { status: "PUBLISHED" } }];
  if (p.category) filter.push({ term: { category_slug: p.category } });
  return {
    size: p.limit * 3,
    _source: ["title"],
    track_total_hits: false,
    query: {
      bool: {
        must: [
          {
            multi_match: {
              query: p.q,
              fields: ["title"],
              type: "bool_prefix",
              operator: "and",
            },
          },
        ],
        filter,
      },
    },
    sort: [{ _score: "desc" }, { created_at: "desc" }],
  };
}

export async function searchSuggestions(
  client: PostSearchClient,
  index: string,
  params: SuggestPostsParams,
): Promise<string[]> {
  const res = await client.search({
    index,
    body: buildSuggestQuery(params),
  });
  const hits = res.body?.hits?.hits ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const h of hits) {
    const title = h._source?.title?.trim();
    if (!title || seen.has(title)) continue;
    seen.add(title);
    out.push(title);
    if (out.length >= params.limit) break;
  }
  return out;
}
