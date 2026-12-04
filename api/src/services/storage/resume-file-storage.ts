import { existsSync } from "fs";
import { readFile } from "fs/promises";
import { randomUUID } from "crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { env } from "@/config/env";

export type StoredResumeRef = {
  bucket: string;
  key: string;
};

export type StoredUploadRecord = {
  s3Key?: string | null;
  fileData?: string | null;
  storedPath?: string | null;
};

let client: S3Client | null = null;

export function isS3Configured(): boolean {
  return Boolean(env.s3Bucket && env.s3Region && env.awsAccessKeyId && env.awsSecretAccessKey);
}

export function buildResumeObjectKey(userId: string, resumeId: string, uploadId: string): string {
  return `resumes/${userId}/${resumeId}/${uploadId}.pdf`;
}

/** S3 object key for a user profile avatar. */
export function buildAvatarObjectKey(userId: string, extension: string): string {
  const ext = extension.replace(/^\./, "").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  return `avatars/${userId}/${randomUUID()}.${ext}`;
}

export function isAvatarObjectKey(value: string | null | undefined): boolean {
  return Boolean(value && /^avatars\/[0-9a-f-]+\//i.test(value));
}

export async function putObjectBytes(
  key: string,
  body: Buffer,
  contentType: string
): Promise<StoredResumeRef> {
  const { bucket, client: s3 } = requireS3();
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: "public, max-age=86400",
      })
    );
  } catch {
    throw Object.assign(new Error("The file could not be stored."), { code: "STORAGE_WRITE_FAILED" });
  }
  return { bucket, key };
}

export async function getObjectBytes(
  key: string
): Promise<{ body: Buffer; contentType: string | null }> {
  const { bucket, client: s3 } = requireS3();
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!result.Body) {
    throw Object.assign(new Error("Stored file is empty."), { code: "STORAGE_READ_FAILED" });
  }
  return {
    body: Buffer.from(await result.Body.transformToByteArray()),
    contentType: result.ContentType || null,
  };
}

export async function deleteObjectKey(key: string): Promise<void> {
  const { bucket, client: s3 } = requireS3();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

function requireS3(): { bucket: string; client: S3Client } {
  if (!isS3Configured()) {
    throw Object.assign(new Error("File storage is not configured."), { code: "STORAGE_NOT_CONFIGURED" });
  }
  if (!client) {
    client = new S3Client({
      region: env.s3Region,
      credentials: {
        accessKeyId: env.awsAccessKeyId,
        secretAccessKey: env.awsSecretAccessKey,
      },
      maxAttempts: 3,
      requestHandler: new NodeHttpHandler({
        requestTimeout: 30_000,
        connectionTimeout: 5_000,
      }),
    });
  }
  return { bucket: env.s3Bucket, client };
}

export function resetS3ClientForTests(): void {
  client = null;
}

export async function putResumePdf(key: string, body: Buffer): Promise<StoredResumeRef> {
  const { bucket, client: s3 } = requireS3();
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: "application/pdf",
      })
    );
  } catch {
    throw Object.assign(new Error("The resume file could not be stored."), { code: "STORAGE_WRITE_FAILED" });
  }
  return { bucket, key };
}

export async function getResumePdf(key: string): Promise<Buffer> {
  const { bucket, client: s3 } = requireS3();
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!result.Body) {
    throw Object.assign(new Error("Stored file is empty."), { code: "STORAGE_READ_FAILED" });
  }
  return Buffer.from(await result.Body.transformToByteArray());
}

export async function deleteResumePdf(key: string): Promise<void> {
  const { bucket, client: s3 } = requireS3();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

/**
 * Uploads the PDF, then runs the database write. If the write throws, the object is deleted.
 * S3 is intentionally outside the database transaction.
 */
export async function commitAfterObjectUpload<T>(params: {
  userId: string;
  resumeId: string;
  uploadId: string;
  body: Buffer;
  commit: (stored: StoredResumeRef) => Promise<T>;
}): Promise<T> {
  const key = buildResumeObjectKey(params.userId, params.resumeId, params.uploadId);
  const stored = await putResumePdf(key, params.body);
  try {
    return await params.commit(stored);
  } catch (error) {
    await deleteResumePdf(key).catch(() => {
      console.error("[Storage] Compensating delete failed.");
    });
    throw error;
  }
}

async function readLocalFile(storedPath: string): Promise<Buffer | null> {
  if (!storedPath || !existsSync(storedPath)) return null;
  return readFile(storedPath);
}

/**
 * Retrieval order for an existing upload row:
 * S3 object, then the legacy Base64 file_data, then a legacy local stored_path.
 */
export async function readStoredResumeBytes(
  upload: StoredUploadRecord,
  readers: {
    readObject?: (key: string) => Promise<Buffer>;
    readLocal?: (storedPath: string) => Promise<Buffer | null>;
  } = {}
): Promise<Buffer | null> {
  const readObject = readers.readObject ?? getResumePdf;
  const readLocal = readers.readLocal ?? readLocalFile;

  if (upload.s3Key) {
    return readObject(upload.s3Key);
  }
  if (upload.fileData) {
    return Buffer.from(upload.fileData, "base64");
  }
  if (upload.storedPath) {
    return readLocal(upload.storedPath);
  }
  return null;
}
