'use client';

import { useState, type ReactNode } from 'react';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import Link from 'next/link';
import ProfilePhoto from './ProfilePhoto';
import styles from './ProfilePanel.module.css';
import { Cake, MapPin, Users, Check, HeartPulse, KeyRound, Pencil, Plus, Settings2, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useFeedback } from '@/contexts/FeedbackContext';
import { getDisplayName } from '@/lib/displayName';
import { supabase } from '@/lib/supabase/client';
import { readProfileCache, saveProfileCache } from '@/lib/storage';
import type { UserProfile } from '@/types/user';

const AGE_OPTIONS: { value: NonNullable<UserProfile['age_range']>; label: string }[] = [
  { value: 'anak', label: 'Anak' },
  { value: 'remaja', label: 'Remaja' },
  { value: 'dewasa_muda', label: 'Dewasa muda' },
  { value: 'dewasa', label: 'Dewasa' },
  { value: 'lansia', label: 'Lansia' },
];

const SEX_OPTIONS: { value: NonNullable<UserProfile['sex']>; label: string }[] = [
  { value: 'laki_laki', label: 'Laki-laki' },
  { value: 'perempuan', label: 'Perempuan' },
  { value: 'prefer_not_to_say', label: 'Tidak ingin menyebutkan' },
];

const CONDITION_PRESETS = [
  'Asma',
  'Diabetes',
  'Hipertensi',
  'Maag / GERD',
  'Riwayat jantung',
  'Kehamilan',
];

const ALLERGY_PRESETS = ['Penisilin', 'Sulfa', 'Kacang', 'Seafood', 'Telur'];

function toggleItem(list: string[], item: string) {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

const tabs = [
  { title: 'Profil Saya', subject: 'data pribadi', icon: UserRound, heading: 'Informasi pribadi', hint: 'Nama ini tampil di beranda dan surat dokter. Isi data lainnya sesuai kebutuhanmu.' },
  { title: 'Kesehatan', subject: 'data kesehatan', icon: HeartPulse, heading: 'Informasi kesehatan', hint: 'Pilih kondisi dan alergi yang sesuai. Kamu bisa menambahkan lebih dari satu.' },
  { title: 'Preferensi', subject: 'preferensi', icon: Settings2, heading: 'Preferensi jawaban', hint: 'Atur cara Medivue menjelaskan hasil cek gejala. Lihat contohnya saat kamu mengubah pilihan.' },
  { title: 'Keamanan', icon: ShieldCheck, heading: 'Keamanan akun', hint: 'Gunakan email yang terhubung ke akun Medivue untuk mengubah kata sandi.' },
];

const field = 'min-h-11 w-full max-w-xl rounded-xl border border-brand-200 bg-white px-4 py-2 text-base focus:border-brand-500 focus:ring-2 focus:ring-brand-200';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1b365d] px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60';
const choice = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-medium hover:border-brand-500 aria-pressed:border-[#005a9c] aria-pressed:bg-blue-100 aria-pressed:text-blue-900';

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <dt>{title}</dt>
      <dd>{children || <span className="font-normal text-slate-500">Belum diisi</span>}</dd>
    </div>
  );
}

interface HealthListProps {
  title: string;
  placeholder: string;
  options: string[];
  values: string[];
  onChange: (values: string[]) => void;
  input: string;
  onInput: (text: string) => void;
  editing: boolean;
}

function withCustom(values: string[], input: string) {
  const value = input.trim();
  if (!value || values.some(item => item.toLowerCase() === value.toLowerCase())) return values;
  return [...values, value];
}

function listChanged(saved: string[] = [], draft: string[] | undefined, input: string) {
  const next = withCustom(draft ?? saved, input);
  return next.length !== saved.length || next.some(item => !saved.includes(item));
}

function HealthList({ title, placeholder, options, values, onChange, input, onInput, editing }: HealthListProps) {
  if (!editing) return <Row title={title}>{values.join(', ')}</Row>;

  function add() {
    onChange(withCustom(values, input));
    onInput('');
  }

  return (
    <Row title={title}>
      <div className="flex flex-wrap gap-2">
        {[...new Set([...options, ...values])].map(item => (
          <button key={item} type="button" className={choice + ' max-w-full [overflow-wrap:anywhere]'}
            aria-pressed={values.includes(item)} onClick={() => onChange(toggleItem(values, item))}>
            {values.includes(item) && <Check size={16} />}{item}
          </button>
        ))}
      </div>
      <div className="mt-3 flex max-w-xl gap-2">
        <input aria-label={placeholder} placeholder={placeholder} value={input} className={field + ' min-w-0'}
          onChange={event => onInput(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add();
            }
          }} />
        <button type="button" disabled={!input.trim()} onClick={add} className={choice + ' disabled:opacity-50'}>
          <Plus size={16} />Tambah
        </button>
      </div>
    </Row>
  );
}

export default function ProfilePanel({ security = false }: { security?: boolean }) {
  const { user, profile, refreshProfile, updateDisplayName } = useAuth();
  const notify = useFeedback();
  const [tab, setTab] = useState(security ? 3 : 0);
  const [drafts, setDrafts] = useState<Partial<Record<number, Partial<UserProfile>>>>({});
  const changes = drafts[tab];
  const editing = changes !== undefined;
  const subject = tabs[tab].subject;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [nameInput, setNameInput] = useState<string | null>(null);
  const [condition, setCondition] = useState('');
  const [allergy, setAllergy] = useState('');
  const [cached] = useState(() => user ? readProfileCache<UserProfile>(user.id) : null);

  const saved = user && profile?.id === user.id ? profile : cached;
  const data = { ...saved, ...changes };
  const name = getDisplayName(user);
  const memberSince = user?.created_at && new Date(user.created_at).toLocaleDateString('id-ID', { dateStyle: 'long' });
  const tone = data.tone_pref ?? 'santai';
  const detail = data.detail_pref ?? 'ringkas';
  const personal = { ...saved, ...drafts[0] };
  const health = drafts[1];
  const preferences = { ...saved, ...drafts[2] };
  const unsaved = [
    (nameInput ?? name).trim() !== name.trim() ||
      (personal.region ?? '').trim() !== (saved?.region ?? '').trim() ||
      (personal.age_range ?? '') !== (saved?.age_range ?? '') ||
      (personal.sex ?? '') !== (saved?.sex ?? ''),
    listChanged(saved?.conditions ?? [], health?.conditions, condition) ||
      listChanged(saved?.allergies ?? [], health?.allergies, allergy) ||
      (health?.uses_bpjs !== undefined && health.uses_bpjs !== !!saved?.uses_bpjs),
    (preferences.tone_pref ?? 'santai') !== (saved?.tone_pref ?? 'santai') ||
      (preferences.detail_pref ?? 'ringkas') !== (saved?.detail_pref ?? 'ringkas'),
  ];

  useUnsavedChanges(unsaved.some(Boolean), 'Perubahan profil belum disimpan. Tinggalkan halaman dan buang perubahan?');
  if (!user) return null;

  function startEditing(fieldName?: string) {
    setError('');
    setDrafts(current => ({ ...current, [tab]: current[tab] ?? {} }));
    if (fieldName) {
      requestAnimationFrame(() => document.getElementById(fieldName)?.focus());
    }
  }

  function personalField(id: string, title: string, icon: ReactNode, value: string | undefined, input: ReactNode) {
    return (
      <div className={styles.personalField}>
        <dt><label htmlFor={editing ? id : undefined}>{icon}{title}</label></dt>
        <dd>
          {editing ? input : (
            <button type="button" aria-label={'Ubah ' + title + ', ' + (value || 'belum diisi')}
              className={styles.editValue} onClick={() => startEditing(id)}>
              {value || <span className="inline-flex items-center gap-1 text-[15px] font-medium text-[#1261a0]"><Plus size={15} /> Tambahkan</span>}
              {value && <Pencil size={15} aria-hidden="true" />}
            </button>
          )}
        </dd>
      </div>
    );
  }

  function patch(values: Partial<UserProfile>) {
    setDrafts(current => ({ ...current, [tab]: { ...current[tab], ...values } }));
    setError('');
  }

  function stopEditing() {
    setDrafts(current => ({ ...current, [tab]: undefined }));
    if (tab === 0) setNameInput(null);
    if (tab === 1) {
      setCondition('');
      setAllergy('');
    }
    setError('');
  }

  async function save() {
    if (!user || saving || !editing || !subject) return;
    const nextName = (nameInput ?? name).trim();
    if (tab === 0 && !nextName) {
      setError('Isi nama tampilan terlebih dahulu.');
      return;
    }
    setSaving(true);
    setError('');
    // Only send edited fields so a late profile fetch cannot erase other settings.
    const updates = { ...changes };
    if (tab === 1 && condition.trim()) updates.conditions = withCustom(data.conditions ?? [], condition);
    if (tab === 1 && allergy.trim()) updates.allergies = withCustom(data.allergies ?? [], allergy);
    try {
      if (Object.keys(updates).length) {
        const { data: row, error: writeError } = await supabase.from('profiles').upsert({
          ...updates, id: user.id, updated_at: new Date().toISOString(),
          region: updates.region === undefined ? undefined : updates.region.trim() || null,
          age_range: 'age_range' in updates ? updates.age_range ?? null : undefined,
          sex: 'sex' in updates ? updates.sex ?? null : undefined,
        }).select('*').single();
        if (writeError) throw writeError;
        saveProfileCache(user.id, row);
        await refreshProfile();
        setDrafts(current => ({ ...current, [tab]: {} }));
      }
      if (tab === 0 && nextName !== name) {
        const result = await updateDisplayName(nextName);
        if (result.error) {
          setError('Nama belum tersimpan. ' + result.error.message);
          return;
        }
      }
      stopEditing();
      notify(subject[0].toUpperCase() + subject.slice(1) + ' berhasil disimpan', '/profile', 'center');
    } catch {
      setError('Gagal menyimpan ' + subject + '. Periksa koneksimu lalu coba lagi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.cover} aria-hidden="true">
        <svg viewBox="0 0 1200 160" preserveAspectRatio="xMidYMid slice" className="size-full" fill="none">
          <path fill="#fff" fillOpacity=".18" d="M0 50 Q190 160 500 95 T970 65 T1300 5 V200 H0Z"/>
          <path fill="#167ca0" fillOpacity=".11" d="M0 60 Q300 185 580 126 T1020 92 T1300 20 V170 H0Z"/>
          <path stroke="white" strokeOpacity=".6" strokeWidth="2" d="M-40 132 Q200 200 470 108 T860 96 T1230 18"/>
          <path stroke="white" strokeOpacity=".88" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M770 72h66l13-14 20 28 22-63 24 96 17-47h34q11-24 22 0h73"/>
        </svg>
      </div>
      <div className={styles.content}>
        <ProfilePhoto name={name} email={user.email} since={memberSince}/>

        <div role="tablist" aria-label="Pengaturan profil" className={styles.tabs}>
          {tabs.map(({ title, icon: Icon }, index) => (
            <button key={title} type="button" role="tab" id={'tab-' + index} aria-selected={tab === index}
              aria-label={unsaved[index] ? title + ', perubahan belum disimpan' : title}
              disabled={saving} aria-controls="profile-section" tabIndex={tab === index ? 0 : -1}
              onKeyDown={event => {
                const target = {
                  ArrowLeft: (index + tabs.length - 1) % tabs.length,
                  ArrowRight: (index + 1) % tabs.length,
                  Home: 0,
                  End: tabs.length - 1,
                }[event.key];
                if (target === undefined) return;
                event.preventDefault();
                const button = document.getElementById('tab-' + target);
                button?.focus();
                button?.click();
              }}
              onClick={() => { setTab(index); setError(''); }}
              className={styles.tab}>
              <span className="relative" aria-hidden="true">
                <Icon size={18} />
                {unsaved[index] && <span className={styles.unsavedDot} />}
              </span>
              {title}
            </button>
          ))}
        </div>

        {unsaved.some(Boolean) && (
          <p className="mt-3 flex items-center gap-2 text-sm font-medium text-amber-900">
            <span className={styles.unsavedDot} aria-hidden="true" />Perubahan belum disimpan
          </p>
        )}
        <section id="profile-section" role="tabpanel" aria-labelledby={'tab-' + tab} tabIndex={0} className={styles.section}>
          <div className={styles.intro}>
            <h2>{tabs[tab].heading}</h2>
            <p>{tabs[tab].hint}</p>
            {tab !== 3 && saved?.updated_at && <p className="text-xs">Data profil diperbarui {new Date(saved.updated_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
            {!editing && subject && (
              <button type="button" className={primary + ' mt-4'} onClick={() => startEditing()}>
                <Pencil size={16} />Edit {subject}
              </button>
            )}
          </div>
          <fieldset disabled={saving} className="min-w-0">
            <dl className={tab === 0 ? styles.personal : styles.list}>
              {tab === 0 && (
                <>
                  {personalField('profile-name', 'Nama tampilan', <UserRound size={17} />, name,
                    <input id="profile-name" aria-label="Nama tampilan" className={field} maxLength={80} value={nameInput ?? name}
                      onChange={event => setNameInput(event.target.value)} />
                  )}
                  {personalField('profile-region', 'Kota atau wilayah', <MapPin size={17} />, data.region,
                    <input id="profile-region" aria-label="Kota atau wilayah" className={field} maxLength={60} value={data.region ?? ''}
                      onChange={event => patch({ region: event.target.value })} placeholder="Contoh: Bandung" />
                  )}
                  {personalField('profile-age', 'Rentang usia', <Cake size={17} />, AGE_OPTIONS.find(item => item.value === data.age_range)?.label,
                    <select id="profile-age" aria-label="Rentang usia" className={field} value={data.age_range ?? ''}
                      onChange={event => patch({ age_range: event.target.value as UserProfile['age_range'] || undefined })}>
                      <option value="">Belum diisi</option>
                      {AGE_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                    </select>
                  )}
                  {personalField('profile-sex', 'Jenis kelamin', <Users size={17} />, SEX_OPTIONS.find(item => item.value === data.sex)?.label,
                    <select id="profile-sex" aria-label="Jenis kelamin" className={field} value={data.sex ?? ''}
                      onChange={event => patch({ sex: event.target.value as UserProfile['sex'] || undefined })}>
                      <option value="">Belum diisi</option>
                      {SEX_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                    </select>
                  )}
                </>
              )}
              {tab === 1 && (
                <>
                  <HealthList title="Kondisi khusus" placeholder="Kondisi lain" editing={editing}
                    options={CONDITION_PRESETS} values={data.conditions ?? []} input={condition} onInput={setCondition}
                    onChange={conditions => patch({ conditions })} />
                  <HealthList title="Alergi" placeholder="Alergi lain" editing={editing}
                    options={ALLERGY_PRESETS} values={data.allergies ?? []} input={allergy} onInput={setAllergy}
                    onChange={allergies => patch({ allergies })} />
                  <Row title="BPJS Kesehatan">
                    {editing ? (
                      <label className="flex min-h-11 items-center gap-3">
                        <input type="checkbox" className="size-5 accent-[#005a9c]" checked={!!data.uses_bpjs}
                          onChange={event => patch({ uses_bpjs: event.target.checked })} />Saya peserta BPJS Kesehatan
                      </label>
                    ) : data.uses_bpjs ? 'Peserta' : 'Belum ditandai sebagai peserta'}
                  </Row>
                </>
              )}
              {tab === 2 && (
                <>
                  <Row title="Gaya bahasa">
                    {editing ? <div className="flex gap-2">
                      <button type="button" className={choice} aria-pressed={tone === 'santai'} onClick={() => patch({ tone_pref: 'santai' })}>Santai</button>
                      <button type="button" className={choice} aria-pressed={tone === 'formal'} onClick={() => patch({ tone_pref: 'formal' })}>Formal</button>
                    </div> : tone === 'santai' ? 'Santai' : 'Formal'}
                  </Row>
                  <Row title="Panjang jawaban">
                    {editing ? <div className="flex gap-2">
                      <button type="button" className={choice} aria-pressed={detail === 'ringkas'} onClick={() => patch({ detail_pref: 'ringkas' })}>Ringkas</button>
                      <button type="button" className={choice} aria-pressed={detail === 'detail'} onClick={() => patch({ detail_pref: 'detail' })}>Detail</button>
                    </div> : detail === 'ringkas' ? 'Ringkas' : 'Detail'}
                  </Row>
                  <Row title="Contoh jawaban">
                    <blockquote className="max-w-xl border-l-2 border-brand-400 pl-4 leading-7">
                      {tone === 'formal' ? 'Kapan Anda mulai merasakan keluhan ini?' : 'Kapan kamu mulai merasa seperti ini?'}
                      {detail === 'detail' && (tone === 'formal' ? ' Jika Anda tidak mengingat waktu pastinya, silakan berikan perkiraan dalam jam atau hari.' : ' Kalau lupa tepatnya, cukup kira-kira aja, misalnya sejak tadi pagi atau dua hari lalu.')}
                    </blockquote>
                  </Row>
                </>
              )}
              {tab === 3 && (
                <>
                  <Row title="Email akun">{user.email}</Row>
                  <Row title="Kata sandi">
                    <p className="mb-4 text-sm font-normal text-slate-600">Periksa email akunmu di halaman Lupa Kata Sandi sebelum mengirim tautan reset.</p>
                    <Link href="/auth/forgot" className={primary}>
                      <KeyRound size={17} />Ubah kata sandi
                    </Link>
                  </Row>
                </>
              )}
            </dl>
          </fieldset>
        </section>
        {error && <p role="alert" className="my-4 text-sm font-medium text-danger-strong">{error}</p>}
        {editing && (
          <div className={styles.actions}>
            <button disabled={saving} onClick={stopEditing} className={choice}>Batal</button>
            <button disabled={saving} onClick={save} className={primary}>
              <Check size={17} />{saving ? 'Menyimpan…' : 'Simpan ' + subject}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
