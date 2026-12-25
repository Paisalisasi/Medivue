import { createContext, useContext } from 'react';

export const AvatarContext = createContext<{
  photo: string | null;
  uploaded: boolean;
  failed: boolean;
  reload: () => void;
  save: (image: Blob | null) => Promise<void>;
} | null>(null);

export function useAvatar() {
  const value = useContext(AvatarContext);
  if (!value) throw new Error('Missing avatar provider');
  return value;
}
