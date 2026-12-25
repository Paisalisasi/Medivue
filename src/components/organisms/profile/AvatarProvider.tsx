'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AvatarContext as Context } from './useAvatar';
import { useAuth } from '@/hooks/useAuth';
import { authenticatedFetch } from '@/lib/supabase/authenticatedFetch';

const endpoint = '/api/profile/avatar';

export default function AvatarProvider({children}:{children:ReactNode}) {
  const {user} = useAuth();
  const [uploaded,setUploaded] = useState<string|null>(null);
  const [failed,setFailed] = useState(false);
  const generation = useRef(0);
  const channel = useRef<BroadcastChannel|null>(null);
  const google = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;
  const fallback = typeof google === 'string' && google.startsWith('https://') ? google : null;

  useEffect(()=>()=>{ if (uploaded) URL.revokeObjectURL(uploaded); },[uploaded]);

  const sync = useCallback(async (method: 'GET'|'PUT'|'DELETE', body?: Blob) => {
    const id = ++generation.current;
    const response = await authenticatedFetch(endpoint,{
      method, body, signal:AbortSignal.timeout(18_000),
    });
    if (!response.ok) throw new Error(String(response.status));
    const data = response.status === 204 ? null : await response.blob();
    if (id !== generation.current) return;
    setUploaded(data ? URL.createObjectURL(data) : null);
    setFailed(false);
  },[]);
  const reload = useCallback(()=>{
    const task = sync('GET');
    const id = generation.current;
    void task.catch(()=>{ if (id === generation.current) setFailed(true); });
  },[sync]);
  useEffect(()=>{
    reload();
    const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('avatar-'+user?.id) : null;
    channel.current = bus;
    if (bus) bus.onmessage = reload;
    return () => { generation.current = -1; channel.current=null; bus?.close(); };
  },[reload,user?.id]);

  async function save(image:Blob|null) {
    await sync(image?'PUT':'DELETE',image ?? undefined);
    channel.current?.postMessage('refresh');
  }
  return <Context.Provider value={{photo:uploaded ?? fallback,uploaded:!!uploaded,failed,reload,save}}>
    {children}
  </Context.Provider>;
}
