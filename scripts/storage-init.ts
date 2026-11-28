/**
 * Creates the storage bucket and makes `public/*` world-readable.
 * Works for MinIO (local), AWS S3 and Cloudflare R2 (R2 ignores bucket policies; use a public bucket/custom domain there).
 *
 *   npm run storage:init
 */
import "dotenv/config";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { env } from "../src/server/lib/env";

async function main() {
  const e = env();
  const s3 = new S3Client({
    region: e.STORAGE_REGION,
    endpoint: e.STORAGE_ENDPOINT || undefined,
    forcePathStyle: e.STORAGE_FORCE_PATH_STYLE,
    credentials: { accessKeyId: e.STORAGE_ACCESS_KEY_ID, secretAccessKey: e.STORAGE_SECRET_ACCESS_KEY },
  });
  const Bucket = e.STORAGE_BUCKET;

  try {
    await s3.send(new HeadBucketCommand({ Bucket }));
    console.log(`bucket "${Bucket}" exists`);
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket }));
    console.log(`bucket "${Bucket}" created`);
  }

  const policy = {
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "PublicReadProcessedMedia",
        Effect: "Allow",
        Principal: { AWS: ["*"] },
        Action: ["s3:GetObject"],
        Resource: [`arn:aws:s3:::${Bucket}/public/*`],
      },
    ],
  };
  try {
    await s3.send(new PutBucketPolicyCommand({ Bucket, Policy: JSON.stringify(policy) }));
    console.log(`public-read policy applied to ${Bucket}/public/*`);
  } catch (err) {
    console.warn("could not apply bucket policy (fine on R2):", (err as Error).message);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
