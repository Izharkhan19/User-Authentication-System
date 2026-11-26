'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from './api';
import { useAuth, type User } from '../store/auth.store';

export function useCurrentUser() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      try {
        const res = await api('/users/me');
        if (!res.ok) {
          if (active) {
            setUser(null);
            router.replace('/login');
          }
          return;
        }

        const data = (await res.json()) as User;
        if (active) {
          setUser(data);
        }
      } catch {
        if (active) {
          setUser(null);
          router.replace('/login');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadUser();

    return () => {
      active = false;
    };
  }, [router, setUser]);

  return { user, loading, setUser };
}
