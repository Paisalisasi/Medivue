import Link from 'next/link';
import { MessageCircle } from 'lucide-react';

export default function ResumeChatLink({ id }: { id: string }) {
  return (
    <Link href={{ pathname: '/checkin', query: { resume: id } }}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-50 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-100">
      <MessageCircle size={16} />Lanjutkan chat
    </Link>
  );
}
