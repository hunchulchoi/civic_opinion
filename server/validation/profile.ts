import { z } from "zod";

export const AGE_BANDS = [
  "10대",
  "20대",
  "30대",
  "40대",
  "50대",
  "60대",
  "70대",
  "80대 이상",
] as const;

export const updateProfileSchema = z.object({
  ageBand: z.enum(AGE_BANDS).nullable(),
});
