# Sintra photo uploads on Vercel
1. In Cloudflare R2 Object Storage, create a private Standard bucket. Keep public development URLs and public custom domains disabled.
2. Create an R2 API token with Object Read & Write access to that bucket. Copy its S3 Access Key ID and Secret Access Key.
3. In Vercel Production settings add R2_BUCKET (exact bucket name), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY. The server also uses your existing CLOUDFLARE_ACCOUNT_ID. D1 continues to store bookings. R2 stores artwork. Deploy the complete updated project including package-lock.json.
4. In the bucket's Settings → CORS Policy paste the following JSON. Add your exact custom domain origin if you use one.
```json
[{"AllowedOrigins":["https://rizdigitalprinting.vercel.app"],"AllowedMethods":["PUT"],"AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3600}]
```
5. Leave the bucket's cleanup rule for incomplete multipart uploads enabled. R2 storage and operation quotas and charges apply. The app imposes no photo-count or MB cap. R2 multipart object and part limits still apply.
6. Select a booth package in Book Now and add JPG, PNG or WebP files. After submission, check My Bookings → Sintra photos, then check the same booking from /admin. A saved booking can receive more photos or retry failed uploads without creating a second booking. Downloads are private, short-lived signed URLs.
