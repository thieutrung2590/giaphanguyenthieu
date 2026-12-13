import crypto from 'crypto';

// Hàm tạo link xem ảnh ổn định theo khung thời gian cố định (bucket = nửa expiresInMinutes)
export function generateSignedUrl(url: string, expiresInMinutes = 15) {
  // 1. Làm tròn mốc hết hạn theo bucket cố định (vd: 1440 phút -> bucket 12 giờ)
  // giúp URL ổn định trong suốt 12 giờ mà vẫn đảm bảo tối thiểu 12 giờ còn hạn
  const totalMs = Math.max(2 * 60 * 1000, expiresInMinutes * 60 * 1000);
  const bucketMs = Math.floor(totalMs / 2);
  const expires = Math.ceil(Date.now() / bucketMs) * bucketMs + bucketMs;

  // 2. Sử dụng BLOB_READ_WRITE_TOKEN làm chìa khóa bí mật để ký
  const secret = process.env.BLOB_READ_WRITE_TOKEN || 'default-secret-key';

  // 3. Tạo chữ ký mã hóa (HMAC SHA-256) từ URL và thời gian hết hạn
  const dataToSign = `${url}:${expires}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(dataToSign)
    .digest('hex');

  // 4. Trả về đường link trỏ tới API của chúng ta kèm theo các thông số bảo mật
  return `/api/secure-photo?url=${encodeURIComponent(url)}&expires=${expires}&signature=${signature}`;
}
