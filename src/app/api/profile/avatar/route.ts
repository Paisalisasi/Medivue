import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { authenticateRequest, unauthorized } from '@/lib/supabase/server';
import { checkAuthRateLimit, verifySameOrigin } from '@/lib/auth/serverAuth';

const maxBytes = 2 * 1024 * 1024;
const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'image/webp' };
const empty = (status: number) => new Response(null, {status, headers:{'Cache-Control':'no-store'}});

async function avatar(request: Request) {
  if (request.method !== 'GET' && !verifySameOrigin(request)) return empty(403);
  const auth = await authenticateRequest(request);
  if (!auth) return unauthorized();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return empty(503);
  // No storage keys or paths from the client. Only this server route can access the bucket.
  const path = auth.user.id + '/avatar.webp';
  const bucket = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false },
  }).storage.from('medivue-avatars');
  try {
    if (request.method === 'GET') {
      const { data, error } = await bucket.download(path);
      if (error) return empty(/not found|does not exist/i.test(error.message) ? 204 : 503);
      return new Response(data,{headers});
    }
    if (!checkAuthRateLimit('avatar:'+auth.user.id, 12, 60_000).allowed) return empty(429);
    if (request.method === 'DELETE') {
      const {error} = await bucket.remove([path]);
      return empty(error ? 503 : 204);
    }
    if (request.headers.get('content-type') !== 'image/png') return empty(415);
    const size = Number(request.headers.get('content-length'));
    if (!Number.isSafeInteger(size) || size < 1) return empty(411);
    if (size > maxBytes) return empty(413);
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length !== size) return empty(400);
    let image: Buffer;
    try {
      const source = sharp(bytes,{limitInputPixels:1024*1024,animated:false});
      const meta = await source.metadata();
      if (meta.format !== 'png' || meta.width !== meta.height || (meta.pages ?? 1)>1) return empty(415);
      image = await source.resize(512,512).webp({quality:86}).toBuffer();
    } catch {
      return empty(415);
    }
    const {error} = await bucket.upload(path, image, {
      contentType:'image/webp', cacheControl:'0', upsert:true,
    });
    if (error) return empty(503);
    return new Response(new Uint8Array(image),{headers});
  } catch {
    return empty(503);
  }
}

export { avatar as GET, avatar as PUT, avatar as DELETE };
