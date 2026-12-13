const {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { config } = require('./config');

const s3Client = new S3Client({
  endpoint: config.minio.internalEndpoint,
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: config.minio.accessKey,
    secretAccessKey: config.minio.secretKey,
  },
});

const BUCKET = config.minio.bucket;

async function ensureBucket(maxRetries = 10, delayMs = 2000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: BUCKET }));
      console.log(`[MinIO] Bucket "${BUCKET}" is ready.`);
      return;
    } catch (err) {
      const status = err?.$metadata?.httpStatusCode;
      if (status === 404 || err?.name === 'NotFound' || err?.name === 'NoSuchBucket') {
        try {
          await s3Client.send(new CreateBucketCommand({ Bucket: BUCKET }));
          console.log(`[MinIO] Created bucket "${BUCKET}".`);
          return;
        } catch (createErr) {
          console.error(`[MinIO] Failed to create bucket (attempt ${attempt}):`, createErr.message);
        }
      } else {
        console.warn(`[MinIO] Waiting for MinIO (attempt ${attempt}/${maxRetries}):`, err.message);
      }
      if (attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

async function listFiles() {
  const res = await s3Client.send(new ListObjectsV2Command({ Bucket: BUCKET }));
  const items = (res.Contents || []).map((obj) => ({
    name: obj.Key,
    size: obj.Size || 0,
    lastModified: obj.LastModified ? obj.LastModified.toISOString() : null,
    etag: (obj.ETag || '').replace(/"/g, ''),
  }));
  items.sort((a, b) => new Date(b.lastModified || 0) - new Date(a.lastModified || 0));
  return items;
}

async function getFileMetadata(objectKey) {
  const res = await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: objectKey }));
  return {
    name: objectKey,
    size: res.ContentLength || 0,
    lastModified: res.LastModified ? res.LastModified.toISOString() : null,
    etag: (res.ETag || '').replace(/"/g, ''),
    contentType: res.ContentType || 'application/octet-stream',
    docKey: res.Metadata?.['doc-key'] || null,
  };
}

async function fileExists(objectKey) {
  try {
    await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: objectKey }));
    return true;
  } catch (err) {
    if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') {
      return false;
    }
    throw err;
  }
}

async function putFile(objectKey, buffer, contentType, docKey) {
  const metadata = docKey ? { 'doc-key': String(docKey) } : undefined;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: objectKey,
      Body: buffer,
      ContentType: contentType,
      Metadata: metadata,
    })
  );
}

async function getFileStream(objectKey) {
  const res = await s3Client.send(new GetObjectCommand({ Bucket: BUCKET, Key: objectKey }));
  return {
    stream: res.Body,
    contentType: res.ContentType || 'application/octet-stream',
    contentLength: res.ContentLength,
  };
}

async function deleteFile(objectKey) {
  await s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: objectKey }));
}

async function getInternalPresignedGetUrl(objectKey) {
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: objectKey,
  });
  return getSignedUrl(s3Client, command, {
    expiresIn: config.minio.presignExpiresSeconds,
  });
}

module.exports = {
  s3Client,
  ensureBucket,
  listFiles,
  getFileMetadata,
  fileExists,
  putFile,
  getFileStream,
  deleteFile,
  getInternalPresignedGetUrl,
};
