import { beforeEach, describe, expect, it, vi } from "vitest";

const { s3Send } = vi.hoisted(() => ({ s3Send: vi.fn() }));

vi.mock("@aws-sdk/client-s3", () => {
  class PutObjectCommand {
    constructor(public input: Record<string, unknown>) {}
  }
  class DeleteObjectCommand {
    constructor(public input: Record<string, unknown>) {}
  }
  class GetObjectCommand {
    constructor(public input: Record<string, unknown>) {}
  }
  return {
    S3Client: class S3Client {
      send = s3Send;
    },
    PutObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
  };
});

vi.mock("@/config/env", () => ({
  env: {
    s3Bucket: "private-resume-bucket",
    s3Region: "us-east-1",
    awsAccessKeyId: "test-access-key",
    awsSecretAccessKey: "test-secret-key",
  },
}));

import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import {
  buildResumeObjectKey,
  commitAfterObjectUpload,
  readStoredResumeBytes,
  resetS3ClientForTests,
} from "./resume-file-storage";

describe("resume file storage", () => {
  beforeEach(() => {
    s3Send.mockReset();
    resetS3ClientForTests();
  });

  it("builds a private object key and uploads without a public ACL", async () => {
    s3Send.mockResolvedValue({});
    const key = buildResumeObjectKey("user-1", "resume-1", "upload-1");
    let committed = false;

    await commitAfterObjectUpload({
      userId: "user-1",
      resumeId: "resume-1",
      uploadId: "upload-1",
      body: Buffer.from("pdf"),
      commit: async (stored) => {
        committed = true;
        expect(stored).toEqual({ bucket: "private-resume-bucket", key });
        return "saved";
      },
    });

    expect(committed).toBe(true);
    expect(key).toBe("resumes/user-1/resume-1/upload-1.pdf");
    expect(s3Send).toHaveBeenCalledTimes(1);
    const command = s3Send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input.Bucket).toBe("private-resume-bucket");
    expect(command.input.Key).toBe(key);
    expect(command.input.ACL).toBeUndefined();
    expect(JSON.stringify(command.input)).not.toContain("test-secret-key");
    expect(JSON.stringify(command.input)).not.toContain("http");
  });

  it("deletes the object when the database commit fails and does not delete when it succeeds", async () => {
    s3Send.mockResolvedValue({});
    await expect(
      commitAfterObjectUpload({
        userId: "user-1",
        resumeId: "resume-1",
        uploadId: "upload-2",
        body: Buffer.from("pdf"),
        commit: async () => {
          throw new Error("db failed");
        },
      })
    ).rejects.toThrow("db failed");

    expect(s3Send).toHaveBeenCalledTimes(2);
    expect(s3Send.mock.calls[0][0]).toBeInstanceOf(PutObjectCommand);
    expect(s3Send.mock.calls[1][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(s3Send.mock.calls[1][0].input.Key).toBe("resumes/user-1/resume-1/upload-2.pdf");

    s3Send.mockClear();
    await commitAfterObjectUpload({
      userId: "user-1",
      resumeId: "resume-1",
      uploadId: "upload-3",
      body: Buffer.from("pdf"),
      commit: async () => "ok",
    });
    expect(s3Send).toHaveBeenCalledTimes(1);
    expect(s3Send.mock.calls[0][0]).toBeInstanceOf(PutObjectCommand);
  });

  it("does not write to the database when the object upload fails", async () => {
    s3Send.mockRejectedValue(new Error("s3 down"));
    const commit = vi.fn();
    await expect(
      commitAfterObjectUpload({
        userId: "user-1",
        resumeId: "resume-1",
        uploadId: "upload-4",
        body: Buffer.from("pdf"),
        commit,
      })
    ).rejects.toThrow("The resume file could not be stored.");
    expect(commit).not.toHaveBeenCalled();
  });

  it("reads S3 first, then legacy file data, then a local path", async () => {
    const readObject = vi.fn(async () => Buffer.from("from-s3"));
    const readLocal = vi.fn(async () => Buffer.from("from-disk"));

    const fromS3 = await readStoredResumeBytes(
      { s3Key: "resumes/a/b/c.pdf", fileData: Buffer.from("legacy").toString("base64"), storedPath: "C:\\old\\resume.pdf" },
      { readObject, readLocal }
    );
    expect(fromS3?.toString()).toBe("from-s3");
    expect(readLocal).not.toHaveBeenCalled();

    const fromBase64 = await readStoredResumeBytes(
      { s3Key: null, fileData: Buffer.from("legacy-bytes").toString("base64"), storedPath: "C:\\old\\resume.pdf" },
      { readObject, readLocal }
    );
    expect(fromBase64?.toString()).toBe("legacy-bytes");
    expect(readLocal).not.toHaveBeenCalled();

    const fromDisk = await readStoredResumeBytes(
      { s3Key: null, fileData: null, storedPath: "C:\\old\\resume.pdf" },
      { readObject, readLocal }
    );
    expect(fromDisk?.toString()).toBe("from-disk");
    expect(readLocal).toHaveBeenCalledWith("C:\\old\\resume.pdf");
  });
});
