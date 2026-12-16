import type { Dispatch, SetStateAction } from 'react';
import type { RegisterPayload } from '@/api/auth';
import type { Challenge, Me, TokenResponse } from '@/types/api';

type AuthStatus = 'loading' | 'unavailable' | 'authenticated' | 'anonymous';
/** Either the session started, or a six-digit code has to be entered first. */
export type SignInOutcome =
  { status: 'authenticated'; user: Me } | { status: 'verification_required'; challenge: Challenge };

export interface AuthContextValue {
  status: AuthStatus;
  restoreSession: () => Promise<void>;
  user: Me | null;
  login: (
    email: string,
    password: string,
    rememberMe: boolean,
    turnstileToken?: string | null,
  ) => Promise<SignInOutcome>;
  register: (payload: RegisterPayload, turnstileToken?: string | null) => Promise<SignInOutcome>;
  /** Finishes a sign-in or sign-up with the emailed code. */
  verifyCode: (challengeId: string, code: string) => Promise<Me>;
  resendCode: (challengeId: string) => Promise<Challenge>;
  logout: () => Promise<void>;
  acceptTokens: (data: TokenResponse) => void;
  setUser: Dispatch<SetStateAction<Me | null>>;
}
