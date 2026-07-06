"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.putObject = putObject;
exports.getObject = getObject;
exports.signedGetUrl = signedGetUrl;
const promises_1 = require("fs/promises");
const path_1 = __importDefault(require("path"));
const localRoot = () => process.env.STORAGE_LOCAL_PATH?.trim() ||
    path_1.default.join(process.cwd(), "data", "storage");
const s3Enabled = () => Boolean(process.env.S3_BUCKET?.trim());
async function putLocal(key, data) {
    const full = path_1.default.join(localRoot(), key);
    await (0, promises_1.mkdir)(path_1.default.dirname(full), { recursive: true });
    await (0, promises_1.writeFile)(full, data);
    return { key, uri: `file://${full}` };
}
async function putS3(key, data, mime) {
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const bucket = process.env.S3_BUCKET.trim();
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
    await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: data,
        ContentType: mime,
    }));
    const base = process.env.S3_PUBLIC_BASE?.trim();
    const uri = base ? `${base.replace(/\/$/, "")}/${key}` : `s3://${bucket}/${key}`;
    return { key, uri };
}
async function putObject(key, data, mime = "application/octet-stream") {
    if (s3Enabled()) {
        try {
            return await putS3(key, data, mime);
        }
        catch (e) {
            // eslint-disable-next-line no-console
            console.warn("[storage] S3 put failed, using local:", e.message);
        }
    }
    return putLocal(key, data);
}
async function getObject(key) {
    if (s3Enabled()) {
        try {
            const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
            const bucket = process.env.S3_BUCKET.trim();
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
            const out = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
            const bytes = await out.Body?.transformToByteArray();
            return bytes ? Buffer.from(bytes) : null;
        }
        catch {
            /* fall through */
        }
    }
    try {
        const full = path_1.default.join(localRoot(), key);
        return await (0, promises_1.readFile)(full);
    }
    catch {
        return null;
    }
}
function signedGetUrl(key, expSec, sig) {
    const base = process.env.PUBLIC_API_BASE?.replace(/\/$/, "") ??
        `http://127.0.0.1:${process.env.PORT ?? 5000}`;
    return `${base}/api/files/object/${encodeURIComponent(key)}?exp=${expSec}&sig=${encodeURIComponent(sig)}`;
}
