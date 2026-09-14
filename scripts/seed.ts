import { loadEnvFile } from "node:process";
import { getPool, closePool } from "../server/db";
import { seedDemoData } from "../server/seed";

try {
  loadEnvFile(".env");
} catch {
  // Compose/Portainer inject DATABASE_URL; local .env is optional.
}

async function main() {
  const clean = process.argv.includes("--clean") || process.argv.includes("-c");
  const client = await getPool().connect();
  try {
    console.log(`🌱 데모용 데이터 생성을 시작합니다...${clean ? " (기존 데모 데이터 정리 포함)" : ""}`);
    const summary = await seedDemoData(client, { clean });
    console.log("✨ 데모용 데이터 생성 완료!");
    console.log(`- 생성된 회원: ${summary.usersCount}명 (모든 연령대 고루 분포)`);
    console.log(`- 생성된 게시글: ${summary.postsCount}개 (4대 카테고리 고루 분포)`);
    console.log(`- 생성된 투표: ${summary.votesCount}건`);
    if (summary.manifestId) {
      console.log(`- 생성된 Daily Manifest ID: ${summary.manifestId}`);
    }
  } finally {
    client.release();
    await closePool();
  }
}

main().catch((err) => {
  console.error("❌ 데모 데이터 생성 실패:", err);
  process.exit(1);
});
