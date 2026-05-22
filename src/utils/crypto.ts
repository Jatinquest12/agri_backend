import { createHash, randomBytes } from "crypto";

export const sha256 = (input: string): string =>
  createHash("sha256").update(input).digest("hex");

export const sha256Buffer = (buf: Buffer): string =>
  createHash("sha256").update(buf).digest("hex");

export const shortToken = (prefix: string): string =>
  `${prefix}-${randomBytes(6).toString("hex")}`;
