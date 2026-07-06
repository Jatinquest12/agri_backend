"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encryptBuffer = encryptBuffer;
exports.decryptBuffer = decryptBuffer;
const crypto_1 = require("crypto");
const keyFromSecret = () => (0, crypto_1.createHash)("sha256")
    .update(process.env.FILE_ENCRYPTION_KEY ?? process.env.JWT_SECRET ?? "dev-file-key")
    .digest();
function encryptBuffer(plain) {
    const key = keyFromSecret();
    const iv = (0, crypto_1.randomBytes)(12);
    const cipher = (0, crypto_1.createCipheriv)("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return { ciphertext, iv, authTag };
}
function decryptBuffer(blob) {
    const key = keyFromSecret();
    const decipher = (0, crypto_1.createDecipheriv)("aes-256-gcm", key, blob.iv);
    decipher.setAuthTag(blob.authTag);
    return Buffer.concat([decipher.update(blob.ciphertext), decipher.final()]);
}
