import ProfilePanel from '@/components/organisms/profile/ProfilePanel';

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <ProfilePanel security={tab === 'security'} />;
}
