import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * AES-256-GCM encryption for contact details at rest.
 * Format: "v1:<iv b64>:<auth tag b64>:<ciphertext b64>".
 */
export type Cipher = {
  encrypt: (plain: string) => string;
  decrypt: (payload: string) => string;
};

export function createCipher(key: Buffer): Cipher {
  if (key.length !== 32) throw new Error("Encryption key must be 32 bytes");
  return {
    encrypt(plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      return ["v1", iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(
        ":",
      );
    },
    decrypt(payload) {
      const [version, iv, tag, data] = payload.split(":");
      if (version !== "v1" || !iv || !tag || !data) throw new Error("Unrecognised ciphertext");
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
      decipher.setAuthTag(Buffer.from(tag, "base64"));
      return Buffer.concat([
        decipher.update(Buffer.from(data, "base64")),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}

/** Development fallback: derive a stable key from a secret. Never used in production. */
export function deriveDevKey(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "travelspace", "contact-encryption", 32));
}
