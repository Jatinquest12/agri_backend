import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const keyFromSecret = (): Buffer =>
  createHash("sha256")
    .update(process.env.FILE_ENCRYPTION_KEY ?? process.env.JWT_SECRET ?? "dev-file-key")
    .digest();

export type EncryptedBlob = {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
};

export function encryptBuffer(plain: Buffer): EncryptedBlob {
  const key = keyFromSecret();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return { ciphertext, iv, authTag };
}

export function decryptBuffer(blob: EncryptedBlob): Buffer {
  const key = keyFromSecret();
  const decipher = createDecipheriv("aes-256-gcm", key, blob.iv);
  decipher.setAuthTag(blob.authTag);
  return Buffer.concat([decipher.update(blob.ciphertext), decipher.final()]);
}
