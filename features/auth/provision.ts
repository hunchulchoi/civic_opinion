import { withTransaction } from "@/server/db";
import type { KakaoProfile } from "./kakao";

const KAKAO_AGE_BAND: Record<string, string> = {
  "10~19": "10대",
  "20~29": "20대",
  "30~39": "30대",
  "40~49": "40대",
  "50~59": "50대",
  "60~69": "60대",
  "70~79": "70대",
  "80~89": "80대 이상",
  "90~": "80대 이상",
};

export class LoginRejectedError extends Error {
  constructor(public reason: "SUSPENDED") {
    super(reason);
  }
}

export async function provisionKakaoUser(
  profile: KakaoProfile,
): Promise<{ userId: string; created: boolean }> {
  return withTransaction(async (db) => {
    const existing = await db.query<{ user_id: string; status: string }>(
      `SELECT i.user_id, u.status
         FROM identities i JOIN users u ON u.id = i.user_id
        WHERE i.provider = 'KAKAO' AND i.provider_subject = $1`,
      [profile.subject],
    );

    if (existing.rows[0]) {
      const { user_id, status } = existing.rows[0];
      if (status === "SUSPENDED") throw new LoginRejectedError("SUSPENDED");
      if (status === "WITHDRAWN") {
        await db.query(
          "UPDATE users SET status='ACTIVE', withdrawn_at=NULL, updated_at=now() WHERE id=$1",
          [user_id],
        );
        await db.query(
          "UPDATE identities SET unlinked_at=NULL WHERE user_id=$1 AND provider='KAKAO'",
          [user_id],
        );
      }
      return { userId: user_id, created: false };
    }

    const user = await db.query<{ id: string }>(
      "INSERT INTO users(status) VALUES ('ACTIVE') RETURNING id",
    );
    const userId = user.rows[0].id;
    await db.query(
      "INSERT INTO identities(user_id, provider, provider_subject) VALUES ($1,'KAKAO',$2)",
      [userId, profile.subject],
    );
    const ageBand = profile.ageRange
      ? (KAKAO_AGE_BAND[profile.ageRange] ?? null)
      : null;
    await db.query(
      `INSERT INTO profiles(user_id, display_name, age_band, age_source, age_updated_at)
       VALUES ($1,$2,$3::text,$4, CASE WHEN $3::text IS NULL THEN NULL ELSE now() END)`,
      [
        userId,
        profile.nickname ?? null,
        ageBand,
        ageBand ? "KAKAO" : "NONE",
      ],
    );
    return { userId, created: true };
  });
}
