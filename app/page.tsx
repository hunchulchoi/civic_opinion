import Link from "next/link";
import { query } from "@/server/db";
import {
  categoryScoreboard,
  isValidAgeBand,
} from "@/features/aggregation/queries";
import { AGE_BANDS } from "@/server/validation/profile";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawBand = typeof sp.ageBand === "string" ? sp.ageBand : null;
  const ageBand = rawBand && isValidAgeBand(rawBand) ? rawBand : null;
  const sb = await categoryScoreboard({ query }, { ageBand });

  return (
    <div>
      <h1 className="text-2xl font-bold">카테고리 스코어보드</h1>
      <p className="mt-1 text-sm text-muted">
        기준시각 {new Date(sb.countedAt).toLocaleString("ko-KR")}
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="연령대 필터">
        <FilterChip href="/" active={!ageBand} label="전체" />
        {AGE_BANDS.map((b) => (
          <FilterChip
            key={b}
            href={`/?ageBand=${encodeURIComponent(b)}`}
            active={ageBand === b}
            label={b}
          />
        ))}
      </div>

      <ol className="mt-6 space-y-3">
        {sb.categories.map((c) => (
          <li
            key={c.slug}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white p-4"
          >
            <span className="w-8 text-center text-lg font-bold" aria-label={`순위 ${c.rank}`}>
              {c.rank}
            </span>
            <div className="min-w-0 flex-1">
              <Link
                href={`/posts?category=${c.slug}`}
                className="font-medium hover:underline"
              >
                {c.name}
              </Link>
              <p className="text-sm text-muted">
                게시글 {c.postCount}개 · 참여 {c.totalCount}표
              </p>
            </div>
            <div className="flex gap-4 text-sm">
              <span className="text-agree font-semibold">찬성 {c.agreeCount}</span>
              <span className="text-disagree font-semibold">
                반대 {c.disagreeCount}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function FilterChip({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-sm ${
        active
          ? "border-accent bg-accent text-white"
          : "border-line bg-white hover:bg-zinc-100"
      }`}
    >
      {label}
    </Link>
  );
}
