import { Redirect } from 'expo-router';
import { useRef, useState, type FormEvent } from 'react';

import { AccessFrame } from '@/components/layout/AccessFrame.web';
import { aboutPhoto } from '@/features/home/photos';
import { primaryButton } from '@/features/home/styles';

import { dashboardPath, platformApi, usePlatform } from './PlatformLayout';
import { PlatformApiError } from './platformApi';
import { control } from './ui';

export function PlatformLogin() {
  const { session } = usePlatform();
  return session ? <Redirect href={dashboardPath} /> : <PlatformSignIn />;
}

export function PlatformSignIn() {
  const { signIn, sessionNotice } = usePlatform();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const requestPending = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestPending.current) return;
    requestPending.current = true;
    setSubmitting(true);
    setError('');
    try {
      signIn(await platformApi.login(email, password));
      setPassword('');
    } catch (error) {
      if (error instanceof PlatformApiError && [401, 403, 422].includes(error.status)) {
        setError('Sign-in failed. Check your Super Admin credentials and try again.');
      } else if (error instanceof PlatformApiError && error.code === 'NOT_CONFIGURED') {
        setError('The platform service hasn’t been configured.');
      } else {
        setError('Couldn’t reach the platform service. Try again in a moment.');
      }
    } finally {
      requestPending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AccessFrame title="Super Admin sign-in" description="Use your platform administrator account to sign in." icon="shield"
      photo={{ source: aboutPhoto.source, title: 'Hospital onboarding', description: 'Review hospital applications and record onboarding decisions.' }}>
      {sessionNotice ? <p role="status" className="mb-4 rounded-xl border border-border bg-subtle px-4 py-3 text-sm text-secondary">{sessionNotice}</p> : null}
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-1.5">
          <label htmlFor="platform-email" className="text-sm font-semibold">Email address</label>
          <input id="platform-email" className={control} type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} readOnly={submitting} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="platform-password" className="text-sm font-semibold">Password</label>
          <div className="relative">
            <input id="platform-password" className={`${control} pr-[4.5rem]`} type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} readOnly={submitting} />
            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-1 top-1 inline-flex min-h-10 items-center rounded-lg bg-transparent px-3 text-sm font-semibold text-primary hover:bg-subtle" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        {error ? <p role="alert" className="rounded-xl border border-[light-dark(#e4b4b6,#7a474c)] bg-[light-dark(#fff3f3,#3a2529)] px-4 py-3 text-sm text-[color:light-dark(#80202b,#f8c6cc)]">{error}</p> : null}
        <button type="submit" className={`${primaryButton} mt-1 min-h-12`} disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AccessFrame>
  );
}
