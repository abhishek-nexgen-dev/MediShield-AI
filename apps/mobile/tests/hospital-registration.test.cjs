const assert = require('node:assert/strict');
const test = require('node:test');

const { submitHospitalApplication, validateRegistrationStep } = require('../src/features/auth/hospitalRegistration.ts');

const values = {
  legalName: ' Example Hospital ',
  city: 'Pune',
  businessReference: ' ',
  contactName: 'Example Admin',
  contactEmail: ' applicant@example.test ',
  password: ' example-only-password ',
  confirmPassword: ' example-only-password ',
};

test('Zod validates only the fields on each step', () => {
  assert.deepEqual(validateRegistrationStep(1, {}), {
    legalName: 'This field is required.',
    city: 'This field is required.',
  });
  assert.deepEqual(validateRegistrationStep(1, values), {});
  assert.deepEqual(validateRegistrationStep(2, values), {});
  assert.deepEqual(validateRegistrationStep(1, { ...values, displayName: ' X ', businessReference: 'X' }), {
    displayName: 'Enter at least 2 characters.',
  });
  assert.deepEqual(validateRegistrationStep(2, {
    ...values,
    businessReference: 'X',
    registrationAuthority: 'a'.repeat(151),
    contactEmail: 'invalid',
    contactPhone: '9876543210',
    confirmPassword: values.password.trim(),
  }), {
    businessReference: 'Enter at least 2 characters.',
    registrationAuthority: 'Enter no more than 150 characters.',
    contactEmail: 'Enter a valid email address.',
    contactPhone: 'Enter the phone number with its country code and no spaces.',
    confirmPassword: 'Passwords must match.',
  });
});

test('invalid final submissions report errors on both steps without a request', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch');
  const result = await submitHospitalApplication({ ...values, city: ' ', confirmPassword: 'different-password' }, 'https://api.example.test');
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(result, {
    status: 'error',
    message: 'Check the highlighted fields and try again.',
    fields: { city: 'This field is required.', confirmPassword: 'Passwords must match.' },
  });
});

test('submission combines both steps in one public request and returns the application reference', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => (
    Response.json({ data: { application: { id: 'synthetic-application' } } }, { status: 201 })
  ));

  const result = await submitHospitalApplication({ ...values, registrationAuthority: ' Example Health Authority ' }, 'https://api.example.test/');
  assert.deepEqual(result, { status: 'submitted', applicationId: 'synthetic-application' });
  assert.equal(fetch.mock.callCount(), 1);
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://api.example.test/api/v1/hospital/apply');
  assert.equal(request.method, 'POST');
  assert.equal(request.credentials, 'omit');
  assert.deepEqual(JSON.parse(request.body), {
    legalName: 'Example Hospital',
    city: 'Pune',
    registrationAuthority: 'Example Health Authority',
    contactName: 'Example Admin',
    contactEmail: 'applicant@example.test',
    password: values.password,
    confirmPassword: values.confirmPassword,
  });
});

test('duplicate applications and validation errors map back to their fields', async (context) => {
  const responses = [
    Response.json({ error: { code: 'APPLICATION_ALREADY_EXISTS' } }, { status: 409 }),
    Response.json({ error: { code: 'EMAIL_ALREADY_EXISTS' } }, { status: 409 }),
    Response.json({ error: { details: { body: [{ path: 'city' }, { path: 'internal' }] } } }, { status: 422 }),
  ];
  context.mock.method(globalThis, 'fetch', async () => responses.shift());

  for (const field of ['businessReference', 'contactEmail', 'city']) {
    const result = await submitHospitalApplication(values, 'https://api.example.test');
    assert.equal(result.status, 'error');
    assert.deepEqual(Object.keys(result.fields), [field]);
  }
});

test('an unconfigured, unreachable, or malformed response cannot show confirmation', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 201 }));
  assert.equal((await submitHospitalApplication(values, '')).status, 'error');
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((await submitHospitalApplication(values, 'https://api.example.test')).status, 'error');

  fetch.mock.mockImplementation(async () => { throw new Error('Simulated network failure'); });
  assert.equal((await submitHospitalApplication(values, 'https://api.example.test')).status, 'error');
});
