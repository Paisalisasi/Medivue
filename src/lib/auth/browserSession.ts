import { IDLE_MS } from './idle';
import { getValidAccessToken } from './tokenStore';

// Stores only a timestamp and account id. Supabase credentials stay out of storage.
const KEY = 'medivue_activity_v2';
type Activity = {owner:string; at:number};
let memory: Activity | null = null;

export function readActivity(): Activity | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return typeof value?.owner === 'string' && Number.isFinite(value.at) ? value : null;
  } catch { return memory; }
}

export function markActivity(owner: string) {
  memory = {owner,at:Date.now()};
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* memory only */ }
}

export function forgetActivity() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* memory only */ }
}

export function watchActivity(owner:string, lock:(expired:boolean)=>void) {
  let timer: ReturnType<typeof setTimeout>;
  let trailing: ReturnType<typeof setTimeout>;
  let lastRenewal = 0;
  let stopped = false;
  let renewing = false;
  const controller = new AbortController();
  const options = {signal:controller.signal, capture:true};
  function stop() {
    stopped = true;
    controller.abort();
    clearTimeout(timer);
    clearTimeout(trailing);
  }
  function check() {
    if (stopped) return false;
    const activity = readActivity();
    const remaining = activity && activity.at + IDLE_MS - Date.now();
    if (!activity || activity.owner !== owner || !remaining || remaining < 0 || remaining > IDLE_MS) {
      stop();
      lock(activity?.owner === owner);
      return false;
    }
    clearTimeout(timer);
    timer = setTimeout(check, remaining);
    return true;
  }
  async function renew() {
    if (renewing || !check()) return;
    renewing = true;
    lastRenewal = Date.now();
    try {
      const token = await getValidAccessToken();
      if (!token || !check()) return;
      const response = await fetch('/api/auth/session',{
        method:'POST',credentials:'same-origin',cache:'no-store',headers:{Authorization:'Bearer '+token},
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]),
      });
      if (response.status === 401 && check()) {
        stop();
        lock(false);
      }
    } catch { /* The local deadline still applies offline. */ }
    finally { renewing = false; }
  }
  function interact(event:Event) {
    if (!event.isTrusted || document.hidden || !check()) return;
    markActivity(owner);
    clearTimeout(trailing);
    if (Date.now()-lastRenewal >= 30_000) void renew();
    else trailing = setTimeout(renew, 1500);
  }
  for (const name of ['pointerdown','keydown','wheel','touchstart']) {
    window.addEventListener(name,interact,{...options,passive:true});
  }
  window.addEventListener('storage',event=>{
    if (event.key===KEY || event.key===null) check();
  },options);
  window.addEventListener('pageshow',check,options);
  window.addEventListener('focus',check,options);
  document.addEventListener('visibilitychange',check,options);
  check();
  return stop;
}
