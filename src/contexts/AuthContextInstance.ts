'use client';

import { createContext } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { UserProfile } from '@/types/user';

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  isLoading: boolean;
  expired: boolean;
  signIn: (email: string, pass: string) => Promise<{ error: Error | null; retryAfterSeconds?: number }>;
  signUp: (email: string, pass: string, redirectPath?: string) => Promise<{
    error: Error | null;
    session?: Session | null;
    user?: User | null;
  }>;
  signInWithGoogle: (redirectPath?: string) => Promise<{ error: Error | null }>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  updateDisplayName: (displayName: string) => Promise<{ error: Error | null }>;
  signOut: (allowDiscard?: boolean) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  isLoading: true,
  expired: false,
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null, session: null, user: null }),
  signInWithGoogle: async () => ({ error: null }),
  resetPassword: async () => ({ error: null }),
  updatePassword: async () => ({ error: null }),
  updateDisplayName: async () => ({ error: null }),
  signOut: async () => {},
  refreshProfile: async () => {},
});
