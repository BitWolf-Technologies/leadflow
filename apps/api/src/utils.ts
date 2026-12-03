import { createHash, randomBytes } from "node:crypto";
export const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export const secret = () => randomBytes(32).toString("hex");
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const objectIdPattern = /^[a-f\d]{24}$/i;
