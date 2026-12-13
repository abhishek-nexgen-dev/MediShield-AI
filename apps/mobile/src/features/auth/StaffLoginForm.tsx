import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { z } from 'zod';

import { AccountField, accountLinkStyle, accountPrimaryStyle, accountPrimaryTextStyle } from './AccountField';
import { StaffHospitalPicker, staffHospitals } from './StaffHospitalPicker';
import { restoreStaffSession, signInStaff, staffDestination, switchStaffHospital, type StaffSession } from './staff-session';

const credentials = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

export function StaffLoginForm() {
  const router = useRouter();
  const { expired } = useLocalSearchParams<{ expired?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string[]; password?: string[] }>({});
  const [pending, setPending] = useState(true);
  const [message, setMessage] = useState('');
  const [selection, setSelection] = useState<StaffSession | null>(null);

  useEffect(() => {
    let active = true;
    restoreStaffSession().then((session) => {
      if (active && session) router.replace(staffDestination(session));
    }).catch(() => {
      if (active) setMessage('Could not check your session. Try signing in again.');
    }).finally(() => {
      if (active) setPending(false);
    });
    return () => { active = false; };
  }, [router]);

  async function submit() {
    if (pending) return;
    const validation = credentials.safeParse({ email, password });
    setMessage('');
    if (!validation.success) {
      setErrors(validation.error.flatten().fieldErrors);
      return;
    }

    setPending(true);
    try {
      const result = await signInStaff(validation.data.email, validation.data.password);
      if (!result.session) {
        setMessage(result.error);
      } else {
        setPassword('');
        if (staffHospitals(result.session).length > 1) setSelection(result.session);
        else router.replace(staffDestination(result.session));
      }
    } catch {
      setMessage('Could not sign in. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  async function selectHospital(hospitalId: string) {
    if (!selection || pending) return;
    setPending(true);
    setMessage('');
    try {
      if (hospitalId === selection.context.hospitalId) {
        router.replace(staffDestination(selection));
        return;
      }
      const result = await switchStaffHospital(hospitalId);
      if (result.session) router.replace(staffDestination(result.session));
      else if (result.error) setMessage(result.error);
      else {
        setSelection(null);
        setMessage('Your session ended. Sign in again to continue.');
      }
    } catch {
      setMessage('Could not select the hospital. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <View className="gap-4">
      {selection ? (
        <StaffHospitalPicker session={selection} pending={pending} onSelect={selectHospital} />
      ) : (
        <>
          <AccountField name="email" label="Email address" type="email" value={email} editable={!pending} error={errors.email?.[0]} onChange={(value) => {
            setEmail(value);
            setErrors((current) => ({ ...current, email: undefined }));
            setMessage('');
          }} />
          <AccountField name="password" label="Password" type="password" value={password} editable={!pending} error={errors.password?.[0]} onChange={(value) => {
            setPassword(value);
            setErrors((current) => ({ ...current, password: undefined }));
            setMessage('');
          }} onSubmit={submit} />
          <Link href="/forgot-password" className={accountLinkStyle}>Forgot password?</Link>
          <Pressable accessibilityRole="button" disabled={pending} onPress={submit} className={accountPrimaryStyle}>
            <Text className={accountPrimaryTextStyle}>{pending ? 'Please wait…' : 'Sign in'}</Text>
          </Pressable>
        </>
      )}
      {(message || expired) ? (
        <Text role="alert" accessibilityLiveRegion="polite" className="text-sm text-secondary">
          {message || 'Sign in to continue to the staff workspace.'}
        </Text>
      ) : null}
      <View className="flex-row flex-wrap gap-x-4 border-t border-border pt-2">
        <Link href="/register-hospital" className={accountLinkStyle}>Register Hospital</Link>
        <Link href="/platform/login" className={accountLinkStyle}>Super Admin sign-in</Link>
      </View>
    </View>
  );
}
