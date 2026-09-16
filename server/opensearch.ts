import { Client } from "@opensearch-project/opensearch";

export function searchConfig() {
  const base = process.env.OPENSEARCH_INDEX || "posts";
  return {
    node:
      process.env.OPENSEARCH_URL ||
      process.env.OPENSEARCH_NODE ||
      "http://localhost:9200",
    username: process.env.OPENSEARCH_USERNAME || undefined,
    password: process.env.OPENSEARCH_PASSWORD || undefined,
    requestTimeoutMs: Number(
      process.env.OPENSEARCH_REQUEST_TIMEOUT_MS ?? 1000,
    ),
    readAlias: process.env.OPENSEARCH_INDEX_POSTS || `${base}-posts-read`,
    writeAlias: `${base}-posts-write`,
    versionedIndex: (v: number) => `${base}-posts-v${v}`,
  };
}

let client: Client | undefined;

export function getSearchClient(): Client {
  if (!client) {
    const cfg = searchConfig();
    client = new Client({
      node: cfg.node,
      auth:
        cfg.username && cfg.password
          ? { username: cfg.username, password: cfg.password }
          : undefined,
      requestTimeout: cfg.requestTimeoutMs,
    });
  }
  return client;
}

export const POSTS_INDEX_SETTINGS = {
  settings: {
    analysis: {
      tokenizer: {
        ko_nori_tokenizer: {
          type: "nori_tokenizer",
          decompound_mode: "mixed",
        },
      },
      filter: {
        ko_pos_filter: {
          type: "nori_part_of_speech",
          stoptags: [
            "E", "IC", "J", "MAG", "MAJ", "MM",
            "SP", "SSC", "SSO", "SC", "SE",
            "XPN", "XSA", "XSN", "XSV",
          ],
        },
      },
      analyzer: {
        ko_index: {
          type: "custom",
          tokenizer: "ko_nori_tokenizer",
          filter: ["ko_pos_filter", "lowercase"],
        },
      },
    },
  },
  mappings: {
    dynamic: "strict",
    properties: {
      post_id: { type: "keyword" },
      title: { type: "text", analyzer: "ko_index" },
      body: { type: "text", analyzer: "ko_index" },
      category_slug: { type: "keyword" },
      status: { type: "keyword" },
      created_at: { type: "date" },
      updated_at: { type: "date" },
    },
  },
} as const;
