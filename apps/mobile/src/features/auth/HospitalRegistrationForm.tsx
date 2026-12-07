import { Link } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { apiOrigin } from '@/constants/api';

import { AccountField, accountLinkStyle, accountPrimaryStyle, accountPrimaryTextStyle } from './AccountField';
import {
  registrationSteps,
  submitHospitalApplication,
  validateRegistrationStep,
  type RegistrationStep,
  type RegistrationValues,
} from './hospitalRegistration';

const textStyle = 'text-sm leading-5 text-[#42554c] dark:text-[#b9cbc2] web:!text-secondary';
const headingStyle = 'text-lg font-bold text-[#13231d] dark:text-[#edf5f1] web:!text-ink';

export function HospitalRegistrationForm({ submitLabel }: { submitLabel: string }) {
  const [step, setStep] = useState<RegistrationStep>(1);
  const [values, setValues] = useState<RegistrationValues>({});
  const [errors, setErrors] = useState<RegistrationValues>({});
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [applicationId, setApplicationId] = useState('');
  const requestPending = useRef(false);
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const focusHeading = useRef(false);
  const currentStep = registrationSteps[step];

  useEffect(() => {
    if (focusHeading.current && Platform.OS === 'web') heading.current?.focus();
    focusHeading.current = false;
  }, [step, applicationId]);

  function changeStep(nextStep: RegistrationStep) {
    focusHeading.current = true;
    setStep(nextStep);
  }

  async function advance() {
    if (requestPending.current) return;

    setMessage('');
    if (step === 1) {
      const basicErrors = validateRegistrationStep(1, values);
      setErrors(basicErrors);
      if (Object.keys(basicErrors).length) {
        setMessage('Check the highlighted fields and try again.');
      } else {
        changeStep(2);
      }
      return;
    }

    setErrors({});
    requestPending.current = true;
    setSubmitting(true);
    const result = await submitHospitalApplication(values, apiOrigin);
    requestPending.current = false;
    setSubmitting(false);

    if (result.status === 'submitted') {
      focusHeading.current = true;
      setValues({});
      setApplicationId(result.applicationId);
      return;
    }

    const fieldErrors = result.fields ?? {};
    setErrors(fieldErrors);
    setMessage(result.message);
    if (registrationSteps[1].fields.some(({ name }) => fieldErrors[name])) changeStep(1);
  }

  if (applicationId) {
    return (
      <View className="gap-3 rounded-xl bg-[#eef6f1] p-4 dark:bg-[#20352c] web:!bg-accent" accessibilityLiveRegion="polite">
        <Text ref={heading} tabIndex={-1} accessibilityRole="header" className={headingStyle}>Application submitted</Text>
        <Text className={textStyle}>The platform team will review your application. Keep this reference for follow-up.</Text>
        <Text selectable className="text-sm font-semibold text-[#13231d] dark:text-[#edf5f1] web:!text-ink">Application reference: {applicationId}</Text>
        <Link href="/" className={accountLinkStyle}>Return home</Link>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <View className="flex-row gap-2">
        {([1, 2] as const).map((number) => {
          const active = step === number;
          const label = registrationSteps[number].title;
          return (
            <View key={number} aria-current={active ? 'step' : undefined} className={`flex-1 gap-1 rounded-xl border px-3 py-2.5 ${active ? 'border-emerald-700 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950 web:!border-primary web:!bg-accent' : 'border-[#dce5df] dark:border-[#30443a] web:!border-border'}`}>
              <Text className={textStyle}>Step {number}{number < step ? ' · Complete' : ''}</Text>
              <Text className="text-sm font-semibold text-[#13231d] dark:text-[#edf5f1] web:!text-ink">{label}</Text>
            </View>
          );
        })}
      </View>
      <View className="gap-1">
        <Text ref={heading} tabIndex={-1} accessibilityRole="header" className={headingStyle}>{currentStep.title}</Text>
        {step === 2 ? <Text className={textStyle}>Applying for {values.legalName?.trim()}</Text> : null}
      </View>
      {currentStep.fields.map(({ name, sectionTitle, ...field }, index) => (
        <Fragment key={name}>
          {sectionTitle ? <Text accessibilityRole="header" className={headingStyle}>{sectionTitle}</Text> : null}
          <AccountField
            name={name}
            {...field}
            editable={!submitting}
            value={values[name] ?? ''}
            error={errors[name]}
            onChange={(value) => {
              setValues((current) => ({ ...current, [name]: value }));
              setErrors((current) => ({ ...current, [name]: undefined }));
              setMessage('');
            }}
            onSubmit={index === currentStep.fields.length - 1 ? advance : undefined}
          />
        </Fragment>
      ))}
      <View className="flex-row gap-3">
        {step === 2 ? (
          <Pressable accessibilityRole="button" disabled={submitting} onPress={() => { setMessage(''); changeStep(1); }} className="min-h-12 items-center justify-center rounded-xl border border-[#b6c8bf] px-5 disabled:opacity-60 dark:border-[#526d60] web:!border-control web:hover:!bg-subtle">
            <Text className="text-base font-semibold text-[#13231d] dark:text-[#edf5f1] web:!text-ink">Previous</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityState={{ busy: submitting }} disabled={submitting} onPress={advance} className={`flex-1 ${accountPrimaryStyle}`}>
          <Text className={accountPrimaryTextStyle}>{step === 1 ? 'Next' : submitting ? 'Submitting…' : submitLabel}</Text>
        </Pressable>
      </View>
      {message ? <Text role="alert" accessibilityLiveRegion="polite" className="text-sm leading-5 text-red-700 dark:text-red-300">{message}</Text> : null}
      <View className="flex-row flex-wrap items-center gap-x-2 border-t border-[#dce5df] pt-2 dark:border-[#30443a] web:!border-border">
        <Text className={textStyle}>Already have an account?</Text>
        <Link href="/login" className={accountLinkStyle}>Sign in</Link>
      </View>
    </View>
  );
}
