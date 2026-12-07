import { z } from 'zod';

const basicFields = [
  { name: 'legalName', label: 'Hospital legal name' },
  { name: 'displayName', label: 'Display name', optional: true },
  { name: 'city', label: 'City' },
  { name: 'state', label: 'State or region', optional: true },
] as const;

const additionalFields = [
  { name: 'businessReference', label: 'Registration number', sectionTitle: 'Registration details', optional: true },
  { name: 'registrationAuthority', label: 'Registration authority', optional: true },
  { name: 'timezone', label: 'Time zone', hint: 'For example, Asia/Kolkata.', optional: true },
  { name: 'contactName', label: 'Contact full name', sectionTitle: 'Admin contact' },
  { name: 'contactEmail', label: 'Contact email', type: 'email' },
  { name: 'contactPhone', label: 'Contact phone', type: 'tel', hint: 'Include the country code, such as +91.', optional: true },
  { name: 'password', label: 'Password', type: 'new-password', hint: 'Use 12 to 128 characters.' },
  { name: 'confirmPassword', label: 'Confirm password', type: 'new-password' },
] as const;

export type RegistrationStep = 1 | 2;
type RegistrationFieldName = (typeof basicFields | typeof additionalFields)[number]['name'];
export type RegistrationValues = Partial<Record<RegistrationFieldName, string>>;

type RegistrationField = {
  name: RegistrationFieldName;
  label: string;
  type?: 'email' | 'tel' | 'new-password';
  hint?: string;
  sectionTitle?: string;
  optional?: boolean;
};

export const registrationSteps: Record<RegistrationStep, { title: string; fields: readonly RegistrationField[] }> = {
  1: { title: 'Basic information', fields: basicFields },
  2: { title: 'Additional details', fields: additionalFields },
};

const allFields = [...basicFields, ...additionalFields];
const validationMessage = 'Check the highlighted fields and try again.';
const unconfirmedMessage = 'We couldn’t confirm your submission. Check your connection and try again.';
const requiredMessage = 'This field is required.';

function textLength(schema: z.ZodString, min: number, max: number) {
  return schema.min(min, `Enter at least ${min} characters.`).max(max, `Enter no more than ${max} characters.`);
}

function optionalText(schema: z.ZodString) {
  return z.string().optional().transform((value) => value?.trim() || undefined).pipe(schema.optional());
}

const requiredText = z.string(requiredMessage).trim().min(1, requiredMessage);
const requiredPassword = z.string(requiredMessage).min(1, requiredMessage);
const passwordPair = z.object({ password: requiredPassword, confirmPassword: requiredPassword });

const basicInfoSchema = z.object({
  legalName: textLength(requiredText, 2, 200),
  displayName: optionalText(textLength(z.string(), 2, 200)),
  city: textLength(requiredText, 2, 100),
  state: optionalText(textLength(z.string(), 1, 100)),
});

const additionalInfoSchema = z.object({
  businessReference: optionalText(textLength(z.string(), 2, 100)),
  registrationAuthority: optionalText(textLength(z.string(), 2, 150)),
  timezone: optionalText(textLength(z.string(), 1, 64)),
  contactName: textLength(requiredText, 2, 120),
  contactEmail: requiredText.pipe(z.email('Enter a valid email address.')),
  contactPhone: optionalText(z.string().regex(/^\+[1-9]\d{6,14}$/, 'Enter the phone number with its country code and no spaces.')),
  password: textLength(requiredPassword, 12, 128),
  confirmPassword: requiredPassword,
}).refine(({ password, confirmPassword }) => password === confirmPassword, {
  path: ['confirmPassword'],
  error: 'Passwords must match.',
  when: ({ value }) => passwordPair.safeParse(value).success,
});

const registrationSchema = additionalInfoSchema.safeExtend(basicInfoSchema.shape);

function getFieldErrors(error: z.ZodError) {
  const errors: RegistrationValues = {};
  for (const { path, message } of error.issues) {
    const field = allFields.find(({ name }) => name === path[0]);
    if (field) errors[field.name] ??= message;
  }
  return errors;
}

export function validateRegistrationStep(step: RegistrationStep, values: RegistrationValues) {
  const result = (step === 1 ? basicInfoSchema : additionalInfoSchema).safeParse(values);
  return result.success ? {} : getFieldErrors(result.error);
}

type ApplicationResult =
  | { status: 'submitted'; applicationId: string }
  | { status: 'error'; message: string; fields?: RegistrationValues };

type ApplicationResponse = {
  data?: { application?: { id?: unknown } };
  error?: { code?: string; details?: { body?: { path?: unknown }[] } };
};

export async function submitHospitalApplication(values: RegistrationValues, apiOrigin: string): Promise<ApplicationResult> {
  const parsed = registrationSchema.safeParse(values);
  if (!parsed.success) {
    return { status: 'error', message: validationMessage, fields: getFieldErrors(parsed.error) };
  }
  if (!apiOrigin) return { status: 'error', message: 'Hospital registration is unavailable. The application service hasn’t been configured.' };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(`${apiOrigin.replace(/\/+$/, '')}/api/v1/hospital/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(parsed.data),
      signal: controller.signal,
    });
    const body: ApplicationResponse | null = await response.json().catch(() => null);
    const id = body?.data?.application?.id;
    if (response.status === 201 && typeof id === 'string' && id) {
      return { status: 'submitted', applicationId: id };
    }
    if (response.status === 409 && body?.error?.code === 'EMAIL_ALREADY_EXISTS') {
      return { status: 'error', message: validationMessage, fields: { contactEmail: 'An account already uses this email address.' } };
    }
    if (response.status === 409 && body?.error?.code === 'APPLICATION_ALREADY_EXISTS') {
      return { status: 'error', message: validationMessage, fields: { businessReference: 'An open application already uses this registration number.' } };
    }
    if (response.status === 422) {
      const details = body?.error?.details?.body;
      const fields: RegistrationValues = {};
      if (Array.isArray(details)) {
        for (const field of allFields) {
          if (details.some((detail) => detail?.path === field.name)) fields[field.name] = 'Check this value and try again.';
        }
      }
      return { status: 'error', message: 'Some application details need attention. Check your entries and try again.', fields };
    }
    return { status: 'error', message: unconfirmedMessage };
  } catch {
    return { status: 'error', message: unconfirmedMessage };
  } finally {
    clearTimeout(timeout);
  }
}
