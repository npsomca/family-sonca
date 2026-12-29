import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { fileUrl } = req.body || {};
    if (!fileUrl) {
      return res.status(400).json({ error: 'Thiếu fileUrl' });
    }

    const publicBase = process.env.R2_PUBLIC_URL.replace(/\/$/, '');
    if (!fileUrl.startsWith(publicBase)) {
      return res.status(200).json({ skipped: true, reason: 'Không phải ảnh R2' });
    }

    const key = fileUrl.slice(publicBase.length + 1);
    if (!key) {
      return res.status(400).json({ error: 'Không xác định được key trên R2' });
    }

    await r2.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
      })
    );

    return res.status(200).json({ deleted: true, key });
  } catch (err) {
    console.error('Lỗi xóa ảnh R2:', err);
    return res.status(500).json({ error: err.message || 'Lỗi server khi xóa ảnh R2' });
  }
}
