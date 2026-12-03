import { z } from "zod";
import { stages } from "../../../../packages/shared/src/index.js";

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  q: z.string().max(100).default(""),
  stage: z.enum(stages).optional(),
  source: z.string().max(30).optional(),
  sort: z.enum(["newest", "oldest", "budget", "name"]).default("newest"),
});
