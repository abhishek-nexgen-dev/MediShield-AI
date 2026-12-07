import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

type FieldType = 'email' | 'password' | 'new-password' | 'tel';

type Props = {
  name: string;
  label: string;
  type?: FieldType;
  value: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  editable?: boolean;
  onChange: (value: string) => void;
  onSubmit?: () => void;
};

export const accountLinkStyle = 'self-start py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300 web:!text-primary';
export const accountPrimaryStyle = 'min-h-12 items-center justify-center rounded-xl bg-emerald-800 px-4 py-3 active:bg-emerald-950 disabled:opacity-60 dark:bg-emerald-400 web:!bg-primary web:hover:!bg-primary-hover';
export const accountPrimaryTextStyle = 'text-base font-bold text-white dark:text-emerald-950 web:!text-on-primary';

export function AccountField({ name, label, type, value, error, hint, optional, editable, onChange, onSubmit }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password' || type === 'new-password';
  const descriptionIds = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(' ');

  return (
    <View className="gap-1.5">
      <View className="min-h-6 flex-row items-center justify-between gap-2">
        <Text className="flex-shrink text-sm font-semibold text-[#13231d] dark:text-[#edf5f1] web:!text-ink">
          {label}{optional ? <Text className="font-normal text-[#42554c] dark:text-[#b9cbc2] web:!text-secondary"> (optional)</Text> : null}
        </Text>
        {isPassword && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${showPassword ? 'Hide' : 'Show'} ${label.toLowerCase()}`} hitSlop={8} onPress={() => setShowPassword((shown) => !shown)}>
            <Text className="text-sm font-semibold text-emerald-800 dark:text-emerald-300 web:!text-primary">{showPassword ? 'Hide' : 'Show'}</Text>
          </Pressable>
        )}
      </View>
      <TextInput
        accessibilityLabel={optional ? `${label} (optional)` : label}
        aria-required={!optional}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionIds || undefined}
        autoCapitalize={type ? 'none' : 'sentences'}
        autoComplete={type === 'password' ? 'current-password' : type ?? 'off'}
        autoCorrect={!type}
        keyboardType={type === 'email' ? 'email-address' : type === 'tel' ? 'phone-pad' : 'default'}
        secureTextEntry={isPassword && !showPassword}
        editable={editable}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        className={`min-h-12 rounded-xl border bg-white px-3.5 text-base text-[#13231d] focus:border-emerald-600 dark:bg-[#182621] dark:text-[#edf5f1] web:!bg-surface web:!text-ink ${error ? 'border-red-600' : 'border-[#b6c8bf] dark:border-[#526d60] web:!border-control web:focus:!border-primary'}`}
      />
      {hint ? <Text nativeID={`${name}-hint`} className="text-sm text-[#42554c] dark:text-[#b9cbc2] web:!text-secondary">{hint}</Text> : null}
      {error ? <Text nativeID={`${name}-error`} className="text-sm text-red-700 dark:text-red-300">{error}</Text> : null}
    </View>
  );
}
