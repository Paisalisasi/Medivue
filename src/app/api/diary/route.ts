import { NextResponse } from 'next/server';
import { authenticateRequest, unauthorized } from '@/lib/supabase/server';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const auth = await authenticateRequest(request);
  if (!auth) return unauthorized();
  const { data, error } = await auth.client.from('diary_entries')
    .select('id,note,severity,created_at').eq('user_id', auth.user.id)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Catatan belum bisa dimuat.' }, { status: 503, headers: noStore });
  return NextResponse.json({ success: true, data }, { headers: noStore });
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth) return unauthorized();
    const body = await request.json();
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (!note || note.length > 1000 || !Number.isInteger(body.severity) || body.severity < 1 || body.severity > 5) {
      return NextResponse.json({ error: 'Catatan atau tingkat keparahan belum valid.' }, { status: 400, headers: noStore });
    }
    const { data, error } = await auth.client.from('diary_entries').insert({
      user_id: auth.user.id, note, severity: body.severity,
    }).select('id,note,severity,created_at').single();
    if (error) return NextResponse.json({ error: 'Catatan belum tersimpan. Coba lagi.' }, { status: 503, headers: noStore });
    return NextResponse.json({ success: true, data }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Gagal mencatat diary' }, { status: 500, headers: noStore });
  }
}
