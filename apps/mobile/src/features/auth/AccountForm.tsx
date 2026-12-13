import { Link } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { AccountField, accountLinkStyle, accountPrimaryStyle, accountPrimaryTextStyle } from './AccountField';

export type AccountMode = 'login' | 'recovery' | 'hospital';

export const accountPages = {
  staff: {
    title: 'Hospital staff sign-in',
    description: 'Use your hospital staff account to open your workspace.',
    sidebarTitle: 'Hospital staff workspace',
    sidebarText: 'Access the workspace assigned to you by your hospital.',
    submit: 'Sign in',
  },
  login: {
    title: 'Sign in to your workspace',
    description: 'Enter your email and password to access MediShield AI.',
    sidebarTitle: 'Connected healthcare starts here.',
    sidebarText: 'A workspace for care teams and patients.',
    submit: 'Sign in',
    unavailable: 'Sign-in is unavailable in this preview.',
  },
  recovery: {
    title: 'Forgot your password?',
    description: 'Enter the email address associated with your account.',
    sidebarTitle: 'Get back to your workspace.',
    sidebarText: 'Use your account email to request a password reset.',
    submit: 'Request password reset',
    unavailable: 'Password reset is unavailable in this preview. No email was sent.',
  },
  hospital: {
    title: 'Register Hospital',
    description: 'Enter basic hospital information, then add registration and admin contact details.',
    sidebarTitle: 'Bring your hospital onboard.',
    sidebarText: 'The platform team reviews each hospital application before activating the administrator account.',
    submit: 'Submit application',
  },
};

type Field = { key: string; label: string; type?: 'email' | 'password' };

const email: Field = { key: 'email', label: 'Email address', type: 'email' };
type PreviewMode = Exclude<AccountMode, 'hospital'>;

const fields: Record<PreviewMode, Field[]> = {
  login: [email, { key: 'password', label: 'Password', type: 'password' }],
  recovery: [email],
};

export function AccountForm({ mode }: { mode: PreviewMode }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const page = accountPages[mode];

  function submit() {
    const nextErrors: Record<string, string> = {};
    for (const field of fields[mode]) {
      const value = values[field.key] ?? '';
      if (!(field.type === 'password' ? value : value.trim())) {
        nextErrors[field.key] = 'This field is required.';
      } else if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
        nextErrors[field.key] = 'Enter a valid email address.';
      }
    }

    setErrors(nextErrors);
    setStatus(Object.keys(nextErrors).length ? 'Check the highlighted fields.' : page.unavailable);
  }

  return (
    <View className="gap-4">
      <Text className="rounded-xl bg-[#eef6f1] px-4 py-3 text-sm leading-5 text-[#25483b] dark:bg-[#20352c] dark:text-emerald-100 web:!bg-accent web:!text-on-accent">
        Preview only. Use sample information.
      </Text>
      {fields[mode].map(({ key, label, type }, index) => (
        <AccountField
          key={key}
          name={key}
          label={label}
          type={type}
          value={values[key] ?? ''}
          error={errors[key]}
          onChange={(value) => {
            setValues((current) => ({ ...current, [key]: value }));
            setErrors((current) => ({ ...current, [key]: '' }));
            setStatus('');
          }}
          onSubmit={index === fields[mode].length - 1 ? submit : undefined}
        />
      ))}
      {mode === 'login' && <Link href="/forgot-password" className={accountLinkStyle}>Forgot password?</Link>}
      <Pressable accessibilityRole="button" onPress={submit} className={accountPrimaryStyle}>
        <Text className={accountPrimaryTextStyle}>{page.submit}</Text>
      </Pressable>
      {status ? <Text role="alert" accessibilityLiveRegion="polite" className="text-sm leading-5 text-[#42554c] dark:text-[#b9cbc2] web:!text-secondary">{status}</Text> : null}
      <View className="flex-row flex-wrap items-center gap-x-2 border-t border-[#dce5df] pt-2 dark:border-[#30443a] web:!border-border">
        {mode === 'login' && <Text className="text-sm text-[#42554c] dark:text-[#b9cbc2] web:!text-secondary">New hospital?</Text>}
        {mode === 'login'
          ? <Link href="/register-hospital" className={accountLinkStyle}>Register Hospital</Link>
          : <Link href="/login" className={accountLinkStyle}>Back to sign in</Link>}
      </View>
      {mode === 'login' && Platform.OS === 'web' ? <Link href="/platform/login" className={accountLinkStyle}>Super Admin sign-in</Link> : null}
    </View>
  );
}
