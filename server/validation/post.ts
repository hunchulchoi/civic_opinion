import { z } from "zod";

export const POST_TITLE_MIN = 2;
export const POST_TITLE_MAX = 100;
export const POST_BODY_MIN = 10;
export const POST_BODY_MAX = 5000;

const NO_CONTROL_CHARS = new RegExp("[\\u0000-\\u001F\\u007F]");
const NO_CONTROL_CHARS_EXCEPT_WS = new RegExp(
  "[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]",
);

export const createPostSchema = z.object({
  title: z
    .string()
    .trim()
    .min(POST_TITLE_MIN, `제목은 ${POST_TITLE_MIN}자 이상`)
    .max(POST_TITLE_MAX, `제목은 ${POST_TITLE_MAX}자 이하`)
    .refine((v) => !NO_CONTROL_CHARS.test(v), "제어 문자는 허용되지 않는다"),
  body: z
    .string()
    .trim()
    .min(POST_BODY_MIN, `본문은 ${POST_BODY_MIN}자 이상`)
    .max(POST_BODY_MAX, `본문은 ${POST_BODY_MAX}자 이하`)
    .refine(
      (v) => !NO_CONTROL_CHARS_EXCEPT_WS.test(v),
      "제어 문자는 허용되지 않는다",
    ),
  category: z.string().min(1).max(64),
  showAgeBand: z.boolean().default(true),
});
