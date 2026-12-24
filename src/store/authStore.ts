import { create } from 'zustand'
import type { Session, Tokens } from '../api/auth'

interface AuthState {
  session: Session | null
  expired: boolean
  signIn: (session: Session) => void
  updateTokens: (previous: string, tokens: Tokens) => void
  signOut: (expired?: boolean) => void
}

// The session manager owns secure persistence. Never write tokens into the trip database.
export const useAuthStore = create<AuthState>(set => ({
  session: null,
  expired: false,
  signIn: session => set({ session, expired: false }),
  updateTokens: (previous, tokens) => set(state =>
    state.session?.refreshToken === previous
      ? { session: { ...state.session, ...tokens } }
      : state),
  signOut: (expired = false) => set({ session: null, expired }),
}))
