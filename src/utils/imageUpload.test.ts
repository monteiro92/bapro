import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractStorageObjectPathFromUrl,
  formatFileSizeKB,
  hasHeicFileSignature,
  isDataImageUrl,
  isStorageDownloadUrl,
  isValidRemoteImageUrl,
  mapStorageUploadError,
  readJpegExifOrientation,
} from './imageUpload';

test('extractStorageObjectPathFromUrl extracts valid path only for app bucket', () => {
  const bucket = 'gen-lang-client-0559496030.firebasestorage.app';
  const validUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/destaques%2Fstore123%2Fprod_123_abc.jpg?alt=media&token=xyz`;
  assert.equal(
    extractStorageObjectPathFromUrl(validUrl, bucket),
    'destaques/store123/prod_123_abc.jpg'
  );

  // Other bucket must be rejected
  const otherBucketUrl =
    'https://firebasestorage.googleapis.com/v0/b/other-bucket.appspot.com/o/destaques%2Fstore123%2Fprod_1.jpg?alt=media';
  assert.equal(extractStorageObjectPathFromUrl(otherBucketUrl, bucket), null);

  // External image URLs must be ignored
  assert.equal(
    extractStorageObjectPathFromUrl('https://images.unsplash.com/photo-123.jpg', bucket),
    null
  );

  // Path traversal must be rejected
  const traversalUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/destaques%2F..%2Fsecret.jpg?alt=media`;
  assert.equal(extractStorageObjectPathFromUrl(traversalUrl, bucket), null);

  // Base64 data URLs must be rejected
  assert.equal(isDataImageUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isValidRemoteImageUrl('data:image/jpeg;base64,/9j/4AAQ'), false);
  assert.equal(isValidRemoteImageUrl(validUrl), true);
  assert.equal(isStorageDownloadUrl(validUrl), true);
});

test('hasHeicFileSignature recognizes iPhone HEIC/HEIF magic bytes', () => {
  const heicHeader = new Uint8Array([
    0x00, 0x00, 0x00, 0x18,
    0x66, 0x74, 0x79, 0x70, // ftyp
    0x68, 0x65, 0x69, 0x63, // heic
    0x00, 0x00, 0x00, 0x00,
  ]);
  assert.equal(hasHeicFileSignature(heicHeader), true);

  const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.equal(hasHeicFileSignature(jpegHeader), false);
});

test('readJpegExifOrientation returns tag 0x0112 when present and 1 otherwise', () => {
  // Minimal JPEG with APP1 EXIF orientation = 6 (rotate 90 CW)
  const bytes = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe1, // APP1
    0x00, 0x20, // length = 32
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x4d, 0x4d, // big endian ("MM")
    0x00, 0x2a, // TIFF magic
    0x00, 0x00, 0x00, 0x08, // IFD0 offset = 8
    0x00, 0x01, // 1 entry
    0x01, 0x12, // Orientation tag
    0x00, 0x03, // SHORT
    0x00, 0x00, 0x00, 0x01, // count = 1
    0x00, 0x06, 0x00, 0x00, // value = 6
    0x00, 0x00, 0x00, 0x00, // next IFD
  ]);
  assert.equal(readJpegExifOrientation(bytes.buffer), 6);

  const nonJpeg = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(readJpegExifOrientation(nonJpeg.buffer), 1);
});

test('mapStorageUploadError returns friendly Portuguese messages', () => {
  assert.match(mapStorageUploadError({ code: 'storage/unauthorized' }), /permiss/i);
  assert.match(mapStorageUploadError({ code: 'storage/retry-limit-exceeded' }), /conex/i);
  assert.match(mapStorageUploadError({ code: 'storage/quota-exceeded' }), /armazenamento/i);
  assert.match(mapStorageUploadError(new Error('Network request failed')), /conex/i);
  assert.equal(formatFileSizeKB(153600), '150 KB');
});
