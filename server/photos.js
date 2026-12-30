import { randomUUID } from 'node:crypto'
import { S3Client, CreateMultipartUploadCommand, UploadPartCommand, ListPartsCommand,
  CompleteMultipartUploadCommand, AbortMultipartUploadCommand, ListObjectsV2Command,
  GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { RequestError } from './validation.js'
import { includesSintra } from '../shared/catalog.js'

const invalid = message => new RequestError(400, message)
export function imageFormat(bytes) {
  const b = Buffer.from(bytes)
  if (b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) return 'png'
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return 'jpg'
  if (b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP') return 'webp'
  return null
}

export function attachPhotos(app, db) {
  const lookup = db.prepare('SELECT "userId", "packageId" FROM bookings WHERE reference = ?')
  let storage
  app.post('/api/photos/:reference/:action', async (req,res) => {
    const { reference, action } = req.params
    const viewer = action === 'list' || action === 'download'
    if (!req.client && !(viewer && req.admin)) throw new RequestError(401,'Sign in first.')
    const booking = await lookup.get(reference)
    if (!booking || (!(viewer && req.admin) && booking.userId !== req.client.userId))
      throw new RequestError(404,'Booking not found.')
    if (!includesSintra(booking.packageId)) throw invalid('This package does not include sintra.')
    const { R2_BUCKET: Bucket, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey,
      CLOUDFLARE_ACCOUNT_ID: account } = process.env
    if (!Bucket || !account || !accessKeyId || !secretAccessKey)
      throw new RequestError(503,'Photo storage is unavailable. Your booking is saved. Try again later.')
    storage ??= new S3Client({ region:'auto', endpoint:'https://' + account + '.r2.cloudflarestorage.com',
      forcePathStyle:true, credentials:{accessKeyId,secretAccessKey}, requestChecksumCalculation:'WHEN_REQUIRED' })
    const prefix = 'sintra/' + reference + '/'
    const manifest = prefix + 'ready/'
    const data = req.body
    if (action === 'list') {
      const page = await storage.send(new ListObjectsV2Command({Bucket, Prefix:manifest, ContinuationToken:data.cursor}))
      return res.json({ files:(page.Contents || []).map(o=>o.Key.slice(manifest.length)), cursor:page.NextContinuationToken })
    }
    if (action === 'start') {
      const name = String(data.name || '').normalize().replace(/[^\p{L}\p{N}._ -]/gu,'_').slice(0,120)
      if (!/\.(jpe?g|png|webp)$/i.test(name)) throw invalid('Choose a JPG, PNG or WebP image.')
      const id = randomUUID() + '_' + name
      const upload = await storage.send(new CreateMultipartUploadCommand({Bucket,Key:prefix+'files/'+id,
        ContentType:'application/octet-stream',ContentDisposition:'attachment'}))
      return res.json({id,uploadId:upload.UploadId})
    }
    const {id,uploadId:UploadId} = data
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}_[\p{L}\p{N}._ -]{1,120}$/u.test(id)) throw invalid('Invalid photo.')
    const obj = {Bucket,Key:prefix+'files/'+id}
    if (action === 'download') {
      const {HeadObjectCommand} = await import('@aws-sdk/client-s3')
      await storage.send(new HeadObjectCommand({Bucket,Key:manifest+id}))
      return res.json({url:await getSignedUrl(storage,new GetObjectCommand(obj),{expiresIn:300})})
    }
    if (typeof UploadId !== 'string' || !UploadId) throw invalid('Missing upload ID.')
    const multipart = {...obj,UploadId}
    if (action === 'part') {
      const PartNumber = data.part
      if (!Number.isInteger(PartNumber) || PartNumber<1 || PartNumber>10000) throw invalid('Invalid upload part.')
      return res.json({url:await getSignedUrl(storage,new UploadPartCommand({...multipart,PartNumber}),{expiresIn:3600})})
    }
    if (action === 'abort') await storage.send(new AbortMultipartUploadCommand(multipart))
    else if (action === 'finish') {
      const Parts = []
      let marker
      do {
        const page = await storage.send(new ListPartsCommand({...multipart,PartNumberMarker:marker}))
        for (const {ETag,PartNumber} of page.Parts || []) Parts.push({ETag,PartNumber})
        marker = page.IsTruncated ? page.NextPartNumberMarker : undefined
      } while (marker)
      await storage.send(new CompleteMultipartUploadCommand({...multipart,MultipartUpload:{Parts}}))
      const header = await storage.send(new GetObjectCommand({...obj,Range:'bytes=0-15'}))
      const format = imageFormat(await header.Body.transformToByteArray())
      if (!format || id.split('.').pop().toLowerCase().replace('jpeg','jpg') !== format) {
        await storage.send(new DeleteObjectCommand(obj))
        throw invalid('The file does not match its image format.')
      }
      await storage.send(new PutObjectCommand({Bucket,Key:manifest+id,Body:''}))
    } else throw invalid('Unknown photo operation.')
    res.json({ok:true})
  })
}
