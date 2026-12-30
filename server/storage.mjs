import fs from 'node:fs/promises';
import path from 'node:path';

export function createStorage(env) {
  if (env.LOCAL_MEDIA) {
    const f = k => path.join(env.LOCAL_MEDIA, k);
    return {
      put: async (k, body) => { await fs.mkdir(path.dirname(f(k)), { recursive: true }); await fs.writeFile(f(k), body); },
      get: async k => { try { return await fs.readFile(f(k)); } catch { return null; } },
      del: async k => { await fs.rm(f(k), { force: true }); },
      list: async () => { try { return (await fs.readdir(env.LOCAL_MEDIA, { recursive: true, withFileTypes: true })).filter(d => d.isFile()).map(d => ({ key: path.relative(env.LOCAL_MEDIA, path.join(d.parentPath, d.name)), date: new Date(0) })); } catch { return []; } }
    };
  }
  if (!env.STORAGE_ENDPOINT || !env.STORAGE_ACCESS_KEY_ID) return null;
  let client;
  const s3 = async () => {
    const m = await import('@aws-sdk/client-s3');
    client ||= new m.S3Client({ region: env.STORAGE_REGION || 'eu-central-1', endpoint: env.STORAGE_ENDPOINT, forcePathStyle: true, credentials: { accessKeyId: env.STORAGE_ACCESS_KEY_ID, secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY }, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
    return m;
  };
  const Bucket = env.STORAGE_BUCKET || 'media';
  return {
    put: async (Key, Body, ContentType) => { const m = await s3(); await client.send(new m.PutObjectCommand({ Bucket, Key, Body, ContentType })); },
    get: async Key => { const m = await s3(); try { const r = await client.send(new m.GetObjectCommand({ Bucket, Key })); return Buffer.from(await r.Body.transformToByteArray()); } catch (e) { if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null; throw e; } },
    del: async Key => { const m = await s3(); await client.send(new m.DeleteObjectCommand({ Bucket, Key })); },
    list: async () => { const m = await s3(); const r = await client.send(new m.ListObjectsV2Command({ Bucket, MaxKeys: 1000 })); return (r.Contents || []).map(o => ({ key: o.Key, date: o.LastModified })); }
  };
}
