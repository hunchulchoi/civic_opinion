import type { Queryable } from "@/server/migrate";
import { buildDailyManifest } from "@/features/aggregation/manifest";

export interface SeedSummary {
  usersCount: number;
  postsCount: number;
  votesCount: number;
  manifestId?: number;
}

interface DemoPostSeed {
  slug: "election" | "realestate" | "welfare" | "local";
  title: string;
  body: string;
  showAgeBand: boolean;
  daysAgo: number;
  agreeBias: number;
  voteWeight: number;
}

const DEMO_POSTS: DemoPostSeed[] = [
  // --- 선거제도 (election) ---
  {
    slug: "election",
    title: "국회의원 동일 지역구 3선 연임 초과 제한 도입",
    body: "국회의원의 특정 지역구 장기 집권에 따른 기득권 타파와 신진 정치인의 진입 장벽 완화를 위해 동일 지역구 3선 연임 초과를 법적으로 제한해야 한다는 주장이 있습니다. 반면 유권자의 자유로운 선택권을 과도하게 제한하고 의정 전문성을 약화시킨다는 반론도 팽팽합니다. 국민 여러분의 의견은 어떠신가요?",
    showAgeBand: true,
    daysAgo: 12,
    agreeBias: 0.68,
    voteWeight: 1.4,
  },
  {
    slug: "election",
    title: "비례대표 의석수 대폭 확대 및 완전 연동형 비례대표제 재도입",
    body: "현행 준연동형 비례대표제는 위성정당 창당 등 편법을 유발하여 민의를 왜곡한다는 비판이 지속되고 있습니다. 사표를 줄이고 다양한 소수자·직능 계층의 목소리를 국회에 반영하기 위해 비례대표 의석을 늘리고 온전한 연동형 비례대표제를 실시해야 할까요?",
    showAgeBand: true,
    daysAgo: 9,
    agreeBias: 0.45,
    voteWeight: 1.0,
  },
  {
    slug: "election",
    title: "선거 연령 만 16세 하향 조정: 청소년 참정권 보장",
    body: "교육 정책과 기후변화 등 미래 사회의 직접적인 당사자인 청소년들에게도 조기에 투표권을 부여하여 민주시민 역량을 강화해야 한다는 주장이 있습니다. 하지만 입시 위주의 학업 분위기 저해와 정치 과열을 우려하는 시각도 존재합니다.",
    showAgeBand: true,
    daysAgo: 7,
    agreeBias: 0.4,
    voteWeight: 1.2,
  },
  {
    slug: "election",
    title: "국회의원 국민소환제 법제화: 무책임한 선출직에 대한 민주적 통제",
    body: "지방자치단체장 및 지방의원에게만 적용되는 주민소환제를 국회의원에게도 동일하게 적용해야 한다는 여론이 높습니다. 반면 상대 정파에 대한 악의적인 정쟁과 임기 중 정국 불안정을 초래할 수 있다는 지적도 있습니다.",
    showAgeBand: false,
    daysAgo: 5,
    agreeBias: 0.78,
    voteWeight: 1.5,
  },
  {
    slug: "election",
    title: "지방선거 기초의원 정당공천제 폐지 및 풀뿌리 생활정치 실현",
    body: "기초의회 선거에서 중앙당 공천권 행사로 인해 지역 일꾼 대신 줄서기 정치가 만연하고 있습니다. 정당공천을 배제하여 진정한 풀뿌리 민주주의를 확립하자는 제안에 대해 어떻게 생각하십니까?",
    showAgeBand: true,
    daysAgo: 3,
    agreeBias: 0.62,
    voteWeight: 0.9,
  },
  {
    slug: "election",
    title: "선거일 법정 유급휴일 의무화 및 사전투표소 확대 설치",
    body: "비정규직 및 중소기업·서비스직 근로자의 참정권을 차별 없이 보장하기 위해 선거일 유급휴일을 전 사업장에 의무화하고 주요 환승역 및 생활 거점 사전투표소를 대폭 증설해야 합니다.",
    showAgeBand: true,
    daysAgo: 1,
    agreeBias: 0.84,
    voteWeight: 1.3,
  },

  // --- 부동산 (realestate) ---
  {
    slug: "realestate",
    title: "청년 및 신혼부부 대상 역세권 장기공공임대 대폭 공급",
    body: "치솟는 전세 대출 금리와 월세 부담으로 청년 세대의 주거 빈곤이 심화되고 있습니다. 도심 역세권 용적률을 대폭 완화하여 청년과 신혼부부가 20년 이상 안정적으로 거주할 수 있는 공공임대주택을 확충해야 합니다.",
    showAgeBand: true,
    daysAgo: 14,
    agreeBias: 0.75,
    voteWeight: 1.5,
  },
  {
    slug: "realestate",
    title: "재건축 초과이익 환수제 폐지 또는 완화 조치",
    body: "도심 내 노후 주택 단지의 신속한 정비와 신규 주택 공급 확대를 위해 재건축 부담금 기준을 대폭 낮추거나 폐지해야 한다는 목소리가 있습니다. 반면 개발이익의 사유화와 부동산 불로소득 투기를 부추긴다는 우려도 큽니다.",
    showAgeBand: true,
    daysAgo: 11,
    agreeBias: 0.42,
    voteWeight: 1.1,
  },
  {
    slug: "realestate",
    title: "전세사기 피해자 주거 안정을 위한 '선구제 후회수' 방안",
    body: "전세사기로 삶의 터전을 잃은 세입자들을 위해 주택도시보증공사(HUG) 등이 보증금 채권을 우선 인수하여 보증금 일부를 선지급하고, 추후 경매와 매각을 통해 공공이 회수하는 법안이 필요합니다.",
    showAgeBand: true,
    daysAgo: 8,
    agreeBias: 0.82,
    voteWeight: 1.6,
  },
  {
    slug: "realestate",
    title: "1가구 1주택 실거주자에 대한 종합부동산세 기준 추가 완화",
    body: "투기 목적이 없는 1세대 1주택 실거주자에 대한 보유세 부담을 징벌적 과세로 볼 수 없으므로, 기본 공제 금액을 상향하거나 장기 보유자에 대한 세액 감면을 확대해야 한다는 제안입니다.",
    showAgeBand: false,
    daysAgo: 6,
    agreeBias: 0.58,
    voteWeight: 1.2,
  },
  {
    slug: "realestate",
    title: "도심 역세권 고밀 복합개발을 위한 용적률 500% 상향 허용",
    body: "도시 외곽의 그린벨트 해제 대신 기존 지하철 역세권의 용적률을 최대 500%까지 끌어올려 직주근접형 컴팩트 시티를 구현해야 한다는 견해입니다. 일조권 침해 및 기반시설 과부하 우려가 맞섭니다.",
    showAgeBand: true,
    daysAgo: 4,
    agreeBias: 0.65,
    voteWeight: 1.0,
  },
  {
    slug: "realestate",
    title: "외국인의 국내 주거용 부동산 취득 규제 및 상호주의 도입",
    body: "일부 외국인들의 국내 아파트 원격 매수 및 투기 행위가 집값 상승을 견인한다는 지적에 따라, 외국인 토지·주택 취득 시 상호주의 규제와 실거주 의무를 강력히 부과해야 한다는 법안입니다.",
    showAgeBand: true,
    daysAgo: 2,
    agreeBias: 0.88,
    voteWeight: 1.4,
  },

  // --- 복지 (welfare) ---
  {
    slug: "welfare",
    title: "지하철 65세 이상 노인 무임승차 연령 70세 상향 조정",
    body: "초고령사회 진입으로 지하철 운영 기관의 누적 적자가 가중되고 있어, 무임승차 기준 연령을 현행 65세에서 70세로 단계적 상향해야 한다는 의견이 힘을 얻고 있습니다. 반면 노인 이동권 박탈 및 복지 축소라는 반대도 만만치 않습니다.",
    showAgeBand: true,
    daysAgo: 13,
    agreeBias: 0.52,
    voteWeight: 1.8,
  },
  {
    slug: "welfare",
    title: "국민연금 개혁: 소득대체율 45% 인상 vs 보험료율 조기 인상",
    body: "노후 빈곤율을 줄이기 위해 연금 수령액을 늘리는 소득대체율 인상이 우선되어야 한다는 주장과, 미래 세대의 과도한 빚을 막기 위해 기금 재정 안정과 보험료율 현실화가 선행되어야 한다는 주장의 격론입니다.",
    showAgeBand: true,
    daysAgo: 10,
    agreeBias: 0.49,
    voteWeight: 1.4,
  },
  {
    slug: "welfare",
    title: "만 0~5세 영유아 보육 및 교육비 국가 100% 완전 책임제",
    body: "국가적 재앙인 저출생 문제를 해결하기 위해 어린이집과 유치원의 교육 보육비를 국가가 전액 지원하고 시설 격차를 해소하는 유보통합을 조속히 완료해야 합니다.",
    showAgeBand: true,
    daysAgo: 8,
    agreeBias: 0.86,
    voteWeight: 1.3,
  },
  {
    slug: "welfare",
    title: "청년 구직자 대상 기본소득(월 50만원) 지원 제도화",
    body: "취업 준비 기간이 길어진 청년들이 역량을 개발하고 자립할 수 있도록 6개월간 월 50만원의 활동지원금을 조건 없이 지원하는 정책에 대한 찬반 의견입니다.",
    showAgeBand: false,
    daysAgo: 5,
    agreeBias: 0.44,
    voteWeight: 1.2,
  },
  {
    slug: "welfare",
    title: "가족 간병비 건강보험 급여화 및 간호간병통합서비스 전국 확대",
    body: "고령화와 만성질환 증가로 인한 '간병 파산'과 '간병 비극'을 막기 위해 사설 간병비를 건강보험 체계로 편입하고 보호자 없는 병원을 제도화해야 한다는 제안입니다.",
    showAgeBand: true,
    daysAgo: 3,
    agreeBias: 0.91,
    voteWeight: 1.5,
  },
  {
    slug: "welfare",
    title: "기초연금 지급 대상 70% 선별 유지 vs 전 노인 100% 보편 지급",
    body: "복지 사각지대와 소득 역전 현상을 없애기 위해 모든 어르신에게 기초연금을 지급해야 한다는 보편주의와, 취약계층 노인에게 더 두텁게 지원해야 한다는 선별주의 복지의 대립입니다.",
    showAgeBand: true,
    daysAgo: 1,
    agreeBias: 0.55,
    voteWeight: 1.1,
  },

  // --- 지역현안 (local) ---
  {
    slug: "local",
    title: "수도권 광역급행철도(GTX) 노선 확대 및 조기 개통",
    body: "수도권 외곽 주민들의 출퇴근 지옥철 문제를 근본적으로 해소하고 30분대 통근 시대를 열기 위해 GTX 사업에 국가 예산을 집중 투입해야 합니다. 막대한 건설비 대비 경제성 문제가 지적됩니다.",
    showAgeBand: true,
    daysAgo: 13,
    agreeBias: 0.71,
    voteWeight: 1.3,
  },
  {
    slug: "local",
    title: "지역사랑상품권(지역화폐) 중앙정부 국비 지원 예산 의무화",
    body: "골목상권 소상공인 매출 증대와 지역 경제 선순환을 위해 지역화폐에 대한 국비 지원을 의무화해야 한다는 입장과, 지자체 자체 재원으로 추진해야 할 자치 사무라는 입장의 논쟁입니다.",
    showAgeBand: true,
    daysAgo: 9,
    agreeBias: 0.69,
    voteWeight: 1.2,
  },
  {
    slug: "local",
    title: "도심 주요 도로 최고 제한속도 '안전속도 5030' 탄력 완화",
    body: "보행자가 없는 심야 시간대나 주요 간선도로에서조차 시속 50km 제한을 일률 적용해 교통 정체와 시민 불편이 가중되므로, 시간대별·구간별 탄력적 속도 완화가 필요하다는 주장입니다.",
    showAgeBand: true,
    daysAgo: 7,
    agreeBias: 0.74,
    voteWeight: 1.4,
  },
  {
    slug: "local",
    title: "공공기관 2차 지방 이전 추진 및 지역 혁신도시 활성화",
    body: "수도권 인구 과밀 해소와 국토 균형 발전을 촉진하기 위해 수도권 소재 공공기관 및 국책 연구기관의 추가 지방 이전을 속도감 있게 추진해야 한다는 의견입니다.",
    showAgeBand: false,
    daysAgo: 4,
    agreeBias: 0.63,
    voteWeight: 1.1,
  },
  {
    slug: "local",
    title: "지자체 공공 길고양이 급식소 설치 및 중성화(TNR) 사업 확대",
    body: "도시 생태계 속 동물과의 공존 및 개체수 조절을 위해 지자체가 체계적인 길고양이 급식소를 운영하고 중성화 지원을 강화해야 한다는 의견과, 위생·소음 민원을 우려하는 주민 의견이 대립합니다.",
    showAgeBand: true,
    daysAgo: 3,
    agreeBias: 0.58,
    voteWeight: 1.0,
  },
  {
    slug: "local",
    title: "스마트 주민센터 야간 및 주말 민원실 시범 운영 확대",
    body: "평일 낮 시간대 방문이 어려운 직장인과 맞벌이 부부를 위해 매주 목요일 야간 및 토요일 오전에 행정복지센터 필수 민원 창구를 탄력 운영해야 한다는 주민들의 건의입니다.",
    showAgeBand: true,
    daysAgo: 1,
    agreeBias: 0.89,
    voteWeight: 1.3,
  },
];

const USER_NAMES = [
  "김철수", "이영희", "박동현", "최서연", "정민준", "한지우", "윤시우", "송서진", "배도윤", "신하은",
  "유준서", "조예은", "오지호", "권서현", "황은우", "백수아", "안시후", "문채원", "양예준", "손서윤",
  "장지민", "서도현", "고유진", "하승우", "문지유", "노민서", "유재원", "전소율", "남윤우", "심예나",
  "노도원", "곽시원", "성지훈", "차은서", "우민혁", "진서아", "염하준", "표지안", "추도윤", "변채은",
  "지민재", "반서율", "라태윤", "석다은", "선우찬", "제갈민", "남궁현", "황보람", "사공은", "독고진",
  "민도현", "방지우", "구태호", "하예린", "표동건", "홍가람", "서유민", "정다혜", "주민혁", "강태희"
];

const AGE_DISTRIBUTION: Array<string | null> = [
  "10대", "10대", "10대", "10대", // 4명
  "20대", "20대", "20대", "20대", "20대", "20대", "20대", "20대", "20대", "20대", // 10명
  "30대", "30대", "30대", "30대", "30대", "30대", "30대", "30대", "30대", "30대", "30대", "30대", // 12명
  "40대", "40대", "40대", "40대", "40대", "40대", "40대", "40대", "40대", "40대", "40대", "40대", // 12명
  "50대", "50대", "50대", "50대", "50대", "50대", "50대", "50대", // 8명
  "60대", "60대", "60대", "60대", "60대", "60대", // 6명
  "70대", "70대", "70대", "70대", // 4명
  "80대 이상", "80대 이상", // 2명
  null, null // 2명 (NONE)
];

function pseudoRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function shuffle<T>(array: T[], rand: () => number): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function seedDemoData(
  db: Queryable,
  options: { clean?: boolean } = {},
): Promise<SeedSummary> {
  await db.query("BEGIN");
  try {
    if (options.clean) {
      await db.query(
        "DELETE FROM vote_events WHERE post_id IN (SELECT id FROM posts WHERE id::text LIKE '00000000-0000-4000-d100-%')",
      );
      await db.query(
        "DELETE FROM votes WHERE post_id IN (SELECT id FROM posts WHERE id::text LIKE '00000000-0000-4000-d100-%')",
      );
    await db.query(
      "DELETE FROM posts WHERE id::text LIKE '00000000-0000-4000-d100-%'",
    );
    await db.query(
      "DELETE FROM profiles WHERE user_id::text LIKE '00000000-0000-4000-d000-%'",
    );
    await db.query(
      "DELETE FROM identities WHERE user_id::text LIKE '00000000-0000-4000-d000-%'",
    );
    await db.query(
      "DELETE FROM users WHERE id::text LIKE '00000000-0000-4000-d000-%'",
    );
  }

  const rand = pseudoRandom(20260914);

  // 1. 카테고리 확인
  const catRes = await db.query<{ id: string; slug: string }>(
    "SELECT id, slug FROM categories WHERE status='ACTIVE'",
  );
  const catMap = new Map<string, string>();
  for (const row of catRes.rows) {
    catMap.set(row.slug, row.id);
  }

  // 2. 60명의 사용자 일괄 생성
  const userIds: string[] = [];
  const userRows: Array<{ id: string; subject: string; name: string; ageBand: string | null; ageSource: string }> = [];
  const totalUsers = USER_NAMES.length;

  for (let i = 1; i <= totalUsers; i++) {
    const hex = i.toString().padStart(12, "0");
    const userId = `00000000-0000-4000-d000-${hex}`;
    const subject = `kakao-demo-user-${hex}`;
    const name = USER_NAMES[i - 1];
    const ageBand = AGE_DISTRIBUTION[(i - 1) % AGE_DISTRIBUTION.length];
    const ageSource = ageBand ? "SELF_DECLARED" : "NONE";

    userIds.push(userId);
    userRows.push({ id: userId, subject, name, ageBand, ageSource });
  }

  // users 배치 삽입
  const userParams: unknown[] = [];
  const userPlaceholders: string[] = [];
  userRows.forEach((u, i) => {
    const p1 = `$${i * 2 + 1}`;
    const p2 = `$${i * 2 + 2}`;
    userParams.push(u.id, "ACTIVE");
    userPlaceholders.push(`(${p1}, ${p2})`);
  });
  await db.query(
    `INSERT INTO users (id, status)
     VALUES ${userPlaceholders.join(", ")}
     ON CONFLICT (id) DO NOTHING`,
    userParams,
  );

  // identities 배치 삽입
  const identParams: unknown[] = [];
  const identPlaceholders: string[] = [];
  userRows.forEach((u, i) => {
    const p1 = `$${i * 3 + 1}`;
    const p2 = `$${i * 3 + 2}`;
    const p3 = `$${i * 3 + 3}`;
    identParams.push(u.id, "KAKAO", u.subject);
    identPlaceholders.push(`(${p1}, ${p2}, ${p3})`);
  });
  await db.query(
    `INSERT INTO identities (user_id, provider, provider_subject)
     VALUES ${identPlaceholders.join(", ")}
     ON CONFLICT (provider, provider_subject) DO NOTHING`,
    identParams,
  );

  // profiles 배치 삽입
  const profParams: unknown[] = [];
  const profPlaceholders: string[] = [];
  userRows.forEach((u, i) => {
    const p1 = `$${i * 4 + 1}`;
    const p2 = `$${i * 4 + 2}`;
    const p3 = `$${i * 4 + 3}`;
    const p4 = `$${i * 4 + 4}`;
    profParams.push(u.id, u.name, u.ageBand, u.ageSource);
    profPlaceholders.push(`(${p1}, ${p2}, ${p3}, ${p4})`);
  });
  await db.query(
    `INSERT INTO profiles (user_id, display_name, age_band, age_source)
     VALUES ${profPlaceholders.join(", ")}
     ON CONFLICT (user_id) DO UPDATE
     SET display_name = EXCLUDED.display_name,
         age_band = EXCLUDED.age_band,
         age_source = EXCLUDED.age_source`,
    profParams,
  );

  // 3. 24개의 데모 게시글 일괄 생성
  const postIds: Array<{ id: string; agreeBias: number; voteWeight: number }> = [];
  const postParams: unknown[] = [];
  const postPlaceholders: string[] = [];
  const baseDate = new Date("2026-09-14T12:00:00Z");

  let pCount = 0;
  for (let idx = 0; idx < DEMO_POSTS.length; idx++) {
    const postSeed = DEMO_POSTS[idx];
    const categoryId = catMap.get(postSeed.slug);
    if (!categoryId) continue;

    const hex = (idx + 1).toString().padStart(12, "0");
    const postId = `00000000-0000-4000-d100-${hex}`;
    const authorId = userIds[idx % userIds.length];

    const createdAt = new Date(
      baseDate.getTime() - postSeed.daysAgo * 86400000 + (idx * 3600000),
    );

    const offset = pCount * 7;
    postParams.push(
      postId,
      authorId,
      categoryId,
      postSeed.title,
      postSeed.body,
      postSeed.showAgeBand,
      createdAt,
    );
    postPlaceholders.push(
      `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, 'PUBLISHED', $${offset + 7})`,
    );

    postIds.push({
      id: postId,
      agreeBias: postSeed.agreeBias,
      voteWeight: postSeed.voteWeight,
    });
    pCount++;
  }

  if (postPlaceholders.length > 0) {
    await db.query(
      `INSERT INTO posts (id, author_user_id, category_id, title, body, show_age_band, status, created_at)
       VALUES ${postPlaceholders.join(", ")}
       ON CONFLICT (id) DO UPDATE
       SET title = EXCLUDED.title,
           body = EXCLUDED.body,
           show_age_band = EXCLUDED.show_age_band,
           created_at = EXCLUDED.created_at`,
      postParams,
    );
  }

  // 4. 투표 및 투표 이벤트 수집 후 청크 배치 삽입
  interface VoteItem {
    id: string;
    postId: string;
    userId: string;
    choice: "AGREE" | "DISAGREE";
    requestId: string;
  }
  const allVotes: VoteItem[] = [];

  for (let pIdx = 0; pIdx < postIds.length; pIdx++) {
    const post = postIds[pIdx];
    const targetVotes = Math.round(14 * post.voteWeight);
    const voters = shuffle(userIds, rand).slice(0, targetVotes);

    for (const voterId of voters) {
      const isAgree = rand() < post.agreeBias;
      const choice = isAgree ? "AGREE" : "DISAGREE";
      const voterNum = userIds.indexOf(voterId) + 1;
      const pHex = (pIdx + 1).toString().padStart(6, "0");
      const uHex = voterNum.toString().padStart(6, "0");
      const voteId = `00000000-0000-4000-d200-${pHex}${uHex}`;
      const requestId = `req-demo-p${pIdx + 1}-u${voterNum}`;

      allVotes.push({
        id: voteId,
        postId: post.id,
        userId: voterId,
        choice,
        requestId,
      });
    }
  }

  // 청크 단위(예: 100개씩)로 votes 및 vote_events 배치 삽입
  const CHUNK_SIZE = 100;
  for (let c = 0; c < allVotes.length; c += CHUNK_SIZE) {
    const chunk = allVotes.slice(c, c + CHUNK_SIZE);

    const vParams: unknown[] = [];
    const vPlaceholders: string[] = [];
    chunk.forEach((v, i) => {
      const off = i * 4;
      vParams.push(v.id, v.postId, v.userId, v.choice);
      vPlaceholders.push(`($${off + 1}, $${off + 2}, $${off + 3}, $${off + 4}, 'ACTIVE')`);
    });

    await db.query(
      `INSERT INTO votes (id, post_id, user_id, choice, status)
       VALUES ${vPlaceholders.join(", ")}
       ON CONFLICT (post_id, user_id) DO UPDATE
       SET choice = EXCLUDED.choice, status = 'ACTIVE'`,
      vParams,
    );

    const veParams: unknown[] = [];
    const vePlaceholders: string[] = [];
    chunk.forEach((v, i) => {
      const off = i * 5;
      veParams.push(v.id, v.postId, v.userId, v.choice, v.requestId);
      vePlaceholders.push(`($${off + 1}, $${off + 2}, $${off + 3}, 'CAST', $${off + 4}, $${off + 5})`);
    });

    await db.query(
      `INSERT INTO vote_events (vote_id, post_id, user_id, action, after_choice, request_id)
       VALUES ${vePlaceholders.join(", ")}
       ON CONFLICT (request_id) DO NOTHING`,
      veParams,
    );
  }

  // 5. 오늘 날짜의 Daily Manifest 생성/갱신
  let manifestId: number | undefined;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const manifest = await buildDailyManifest(db, today);
    manifestId = manifest.id;
  } catch {
    /* optional manifest build */
  }

    await db.query("COMMIT");

    return {
      usersCount: userIds.length,
      postsCount: postIds.length,
      votesCount: allVotes.length,
      manifestId,
    };
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  }
}

