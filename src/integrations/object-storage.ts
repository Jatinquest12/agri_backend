import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

export type StoragePutResult = { key: string; uri: string };

const localRoot = (): string =>
  process.env.STORAGE_LOCAL_PATH?.trim() ||
  path.join(process.cwd(), "data", "storage");

const s3Enabled = (): boolean =>
  Boolean(process.env.S3_BUCKET?.trim());

async function putLocal(key: string, data: Buffer): Promise<StoragePutResult> {
  const full = path.join(localRoot(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return { key, uri: `file://${full}` };
}

async function putS3(key: string, data: Buffer, mime: string): Promise<StoragePutResult> {
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const bucket = process.env.S3_BUCKET!.trim();
  const client = new S3Client({
    region: process.env.S3_REGION ?? "us-east-1",
    endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: process.env.S3_ACCESS_KEY_ID
      ? {
          accessKeyId: process.env.S3_ACCESS_KEY_ID,
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
        }
      : undefined,
  });
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: data,
      ContentType: mime,
    }),
  );
  const base = process.env.S3_PUBLIC_BASE?.trim();
  const uri = base ? `${base.replace(/\/$/, "")}/${key}` : `s3://${bucket}/${key}`;
  return { key, uri };
}

export async function putObject(
  key: string,
  data: Buffer,
  mime = "application/octet-stream",
): Promise<StoragePutResult> {
  if (s3Enabled()) {
    try {
      return await putS3(key, data, mime);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn("[storage] S3 put failed, using local:", (e as Error).message);
    }
  }
  return putLocal(key, data);
}

export async function getObject(key: string): Promise<Buffer | null> {
  if (s3Enabled()) {
    try {
      const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
      const bucket = process.env.S3_BUCKET!.trim();
      const client = new S3Client({
        region: process.env.S3_REGION ?? "us-east-1",
        endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
        credentials: process.env.S3_ACCESS_KEY_ID
          ? {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
            }
          : undefined,
      });
      const out = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      const bytes = await out.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      /* fall through */
    }
  }
  try {
    const full = path.join(localRoot(), key);
    return await readFile(full);
  } catch {
    return null;
  }
}

export function signedGetUrl(key: string, expSec: number, sig: string): string {
  const base =
    process.env.PUBLIC_API_BASE?.replace(/\/$/, "") ??
    `http://127.0.0.1:${process.env.PORT ?? 5000}`;
  return `${base}/api/files/object/${encodeURIComponent(key)}?exp=${expSec}&sig=${encodeURIComponent(sig)}`;
}
