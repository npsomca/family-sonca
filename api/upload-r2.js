import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { fileName, contentType, base64Data } = req.body || {};
    if (!fileName || !base64Data) {
      return res.status(400).json({ error: 'Thiếu dữ liệu ảnh' });
    }

    const buffer = Buffer.from(base64Data, 'base64');

    await r2.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: fileName,
        Body: buffer,
        ContentType: contentType || 'image/jpeg',
      })
    );

    const publicBase = process.env.R2_PUBLIC_URL.replace(/\/$/, '');
    const publicUrl = `${publicBase}/${fileName}`;

    return res.status(200).json({ url: publicUrl });
  } catch (err) {
    console.error('Lỗi upload R2:', err);
    return res.status(500).json({ error: err.message || 'Lỗi server khi upload R2' });
  }
}
