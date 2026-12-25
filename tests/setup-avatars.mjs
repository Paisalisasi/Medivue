import {createClient} from '@supabase/supabase-js';
import assert from 'node:assert/strict';

const url=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
assert(url.protocol==='https:' && url.hostname.endsWith('.supabase.co'));
const {storage}=createClient(url.origin,process.env.SUPABASE_SERVICE_ROLE_KEY,{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
});
const bucket='medivue-avatars';
const existing=await storage.getBucket(bucket);
if(existing.error){
  if(!/not found/i.test(existing.error.message)) throw Error('Storage unavailable: '+existing.error.status);
  const {error}=await storage.createBucket(bucket,{public:false,fileSizeLimit:2097152,allowedMimeTypes:['image/webp']});
  if(error) throw Error('Bucket creation failed: '+error.status);
}
const {data,error}=await storage.getBucket(bucket);
assert(!error && data && data.public===false && Number(data.file_size_limit)===2097152);
assert.deepEqual(data.allowed_mime_types,['image/webp']);
console.log('Verified private medivue-avatars, WebP only, 2 MiB limit');
