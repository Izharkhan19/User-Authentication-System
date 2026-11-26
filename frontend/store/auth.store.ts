import { create } from 'zustand';

export type User = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
};

type State = {
  user: User | null;
  setUser: (u: User | null) => void;
};

export const useAuth = create<State>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));

export const useAuthStore = useAuth;
