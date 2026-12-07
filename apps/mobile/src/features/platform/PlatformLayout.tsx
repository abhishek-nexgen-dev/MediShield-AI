import { Slot, usePathname, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { PublicLink } from '@/components/layout/PublicLink';
import { apiOrigin } from '@/constants/api';
import { Brand } from '@/features/home/Brand';
import { homepageClasses, secondaryButton } from '@/features/home/styles';
import { useHomeTheme } from '@/features/home/theme';

import { accessTokenExpiry, createPlatformApi, PlatformApiError, type PlatformSession } from './platformApi';

export const platformApi = createPlatformApi(apiOrigin);
export const dashboardPath = '/platform/dashboard';
export const applicationsPath = '/platform/hospital-applications';
export const hospitalsPath = '/platform/hospitals';

const navigation = [
  { href: dashboardPath, label: 'Dashboard' },
  { href: applicationsPath, label: 'Hospital applications' },
  { href: hospitalsPath, label: 'Hospitals' },
] as const;

const shellWidth = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
const navLink = 'inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-secondary no-underline hover:bg-subtle hover:text-ink';

const PlatformContext = createContext<{
  session: PlatformSession | null;
  signIn: (session: PlatformSession) => void;
  handleAccessError: (error: unknown) => boolean;
  sessionNotice: string;
} | null>(null);

export function usePlatform() {
  const context = useContext(PlatformContext);
  if (!context) throw new Error('Platform workspace requires its session provider.');
  return context;
}

export function PlatformLayout() {
  const [session, setSession] = useState<PlatformSession | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');
  const [theme] = useHomeTheme();
  const pathname = usePathname();
  const router = useRouter();

  const endSession = useCallback((message: string) => {
    setSession(null);
    setSessionNotice(message);
  }, []);

  const handleAccessError = useCallback((error: unknown) => {
    if (!(error instanceof PlatformApiError)) return false;
    if (error.status === 401) {
      endSession('Your session expired. Sign in again to continue.');
      return true;
    }
    if (error.status === 403) {
      endSession('Platform access is unavailable for this session.');
      return true;
    }
    return false;
  }, [endSession]);

  useEffect(() => {
    if (!session) return;
    const expiresAt = accessTokenExpiry(session.accessToken);
    if (!expiresAt) return;
    const timeout = window.setTimeout(() => endSession('Your session expired. Sign in again to continue.'), Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [endSession, session]);

  return (
    <PlatformContext.Provider value={{ session, sessionNotice, handleAccessError, signIn: (next) => { setSessionNotice(''); setSession(next); } }}>
      <div className={`${homepageClasses(theme)} flex flex-col`} data-theme={theme}>
        <Head><title>{session ? 'Super Admin | MediShield AI' : 'Super Admin sign-in | MediShield AI'}</title><meta name="robots" content="noindex" /></Head>
        <a href="#platform-content" className={`${secondaryButton} fixed left-4 top-2 z-50 -translate-y-[150%] focus:translate-y-0`}>Skip to content</a>
        <header className="shrink-0 border-b border-border bg-surface">
          <div className={`${shellWidth} flex min-h-[4.5rem] flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-4">
              <Brand href="/" />
              <span className="border-l border-border pl-3 text-sm font-semibold text-secondary sm:pl-4">Super Admin</span>
            </div>
            <nav aria-label="Super Admin navigation" className="flex flex-wrap items-center gap-2">
              {session ? (
                <>
                  {navigation.map(({ href, label }) => (
                    <PublicLink key={href} href={href} aria-current={pathname === href ? 'page' : undefined} className={`${navLink} ${pathname === href || pathname.startsWith(`${href}/`) ? 'bg-accent !text-on-accent' : ''}`}>{label}</PublicLink>
                  ))}
                  <button type="button" className={secondaryButton} onClick={() => { endSession('You signed out.'); router.replace('/platform/login'); }}>Sign out</button>
                </>
              ) : (
                <>
                  <PublicLink href="/" className={navLink}>Home</PublicLink>
                  <PublicLink href="/login" className={secondaryButton}>General sign-in</PublicLink>
                </>
              )}
            </nav>
          </div>
        </header>
        <main id="platform-content" tabIndex={-1} className={`${shellWidth} flex flex-1 flex-col py-7 sm:py-10 ${session ? '' : 'justify-center'}`}>
          <Slot />
        </main>
        <footer className="shrink-0 border-t border-border bg-surface">
          <div className={`${shellWidth} flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3`}>
            <p className="text-sm font-medium text-secondary">MediShield AI <span className="text-muted">· Platform administration</span></p>
            <nav aria-label="Platform footer">
              <PublicLink href="/register-hospital" className={`${navLink} -ml-3 sm:ml-0`}>Register a hospital</PublicLink>
            </nav>
          </div>
        </footer>
      </div>
    </PlatformContext.Provider>
  );
}
