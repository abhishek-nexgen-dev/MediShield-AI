const assert = require('node:assert/strict');
const test = require('node:test');

const { accessTokenExpiry, createPlatformApi, isReviewable, PlatformApiError } = require('../src/features/platform/platformApi.ts');

const api = createPlatformApi('https://api.example.test/');
const applicationId = '12345678-1234-4234-8234-123456789abc';
const user = { email: 'admin@example.test', displayName: 'Test Admin', role: 'PLATFORM_ADMIN' };

test('platform login uses its own endpoint and retains only the access token', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => (
    Response.json({ data: { accessToken: 'test-access-token', refreshToken: 'test-refresh-token', user } })
  ));
  const result = await api.login(' admin@example.test ', ' test password ');
  assert.deepEqual(result, { accessToken: 'test-access-token', user });
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(url, 'https://api.example.test/api/v1/platform/auth/login');
  assert.equal(request.method, 'POST');
  assert.equal(request.credentials, 'omit');
  assert.equal(request.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(request.body), { email: 'admin@example.test', password: ' test password ' });
});

test('list, detail, and review use the current bearer token and application version', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({ data: {} }));
  await api.list('test-access-token', 0);
  await api.list('test-access-token', 10, 'SUBMITTED');
  await api.detail('test-access-token', applicationId);
  await api.review('test-access-token', applicationId, { decision: 'APPROVED', reason: ' Verified details. ', expectedVersion: 3 });

  const prefix = 'https://api.example.test/api/v1/platform/hospital-applications';
  assert.deepEqual(fetch.mock.calls.map((call) => call.arguments[0]), [
    `${prefix}?limit=10&offset=0`, `${prefix}?limit=10&offset=10&status=SUBMITTED`, `${prefix}/${applicationId}`, `${prefix}/${applicationId}/review`,
  ]);
  for (const call of fetch.mock.calls) {
    const request = call.arguments[1];
    assert.equal(request.headers.Authorization, 'Bearer test-access-token');
    assert.equal(request.cache, 'no-store');
    assert.equal(request.credentials, 'omit');
  }
  assert.deepEqual(JSON.parse(fetch.mock.calls[3].arguments[1].body), { decision: 'APPROVED', reason: 'Verified details.', expectedVersion: 3 });
});

test('session rejection and optimistic concurrency errors retain their status and code', async (context) => {
  const responses = [
    Response.json({ data: { accessToken: 'test-access-token', user: { ...user, role: 'HOSPITAL_ADMIN' } } }),
    Response.json({ error: { code: 'TOKEN_REVOKED' } }, { status: 401 }),
    Response.json({ error: { code: 'VERSION_CONFLICT' } }, { status: 409 }),
  ];
  context.mock.method(globalThis, 'fetch', async () => responses.shift());

  const matchesError = (status, code) => (error) => error instanceof PlatformApiError && error.status === status && error.code === code;
  await assert.rejects(api.login('admin@example.test', 'test password'), matchesError(403, 'FORBIDDEN'));
  await assert.rejects(api.detail('test-access-token', applicationId), matchesError(401, 'TOKEN_REVOKED'));
  await assert.rejects(api.review('test-access-token', applicationId, { decision: 'REJECTED', reason: 'Missing details.', expectedVersion: 1 }), matchesError(409, 'VERSION_CONFLICT'));
});

test('deleting an application sends its version to the protected endpoint', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({ data: { deleted: true, applicationId } }));
  const result = await api.deleteApplication('test-access-token', applicationId, 4);
  assert.equal(result.deleted, true);
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(url, `https://api.example.test/api/v1/platform/hospital-applications/${applicationId}`);
  assert.equal(request.method, 'DELETE');
  assert.equal(request.headers.Authorization, 'Bearer test-access-token');
  assert.equal(request.credentials, 'omit');
  assert.deepEqual(JSON.parse(request.body), { expectedVersion: 4 });
});

test('dashboard and application details use authenticated platform endpoints and expose the applicant status', async (context) => {
  const applicant = {
    id: '12345678-1234-4234-8234-123456789def',
    email: 'fictional-applicant@example.test',
    displayName: 'Fictional Applicant',
    status: 'PENDING',
    requestedRole: 'HOSPITAL_ADMIN',
  };
  const responses = [
    Response.json({ data: { hospitalsByStatus: { ACTIVE: 1 }, applicationsByStatus: { SUBMITTED: 2 }, usersByStatus: {} } }),
    Response.json({ data: { id: applicationId, status: 'SUBMITTED', version: 1, applicant } }),
    Response.json({ data: { application: { id: applicationId, status: 'PROVISIONED', version: 2 }, applicantStatus: 'ACTIVE' } }),
  ];
  const fetch = context.mock.method(globalThis, 'fetch', async () => responses.shift());

  assert.equal((await api.dashboard('test-access-token')).hospitalsByStatus.ACTIVE, 1);
  assert.deepEqual((await api.detail('test-access-token', applicationId)).applicant, applicant);
  assert.equal((await api.review('test-access-token', applicationId, { decision: 'APPROVED', reason: 'Verified details.', expectedVersion: 1 })).applicantStatus, 'ACTIVE');

  const prefix = 'https://api.example.test/api/v1/platform';
  assert.deepEqual(fetch.mock.calls.map((call) => call.arguments[0]), [
    `${prefix}/dashboard`, `${prefix}/hospital-applications/${applicationId}`, `${prefix}/hospital-applications/${applicationId}/review`,
  ]);
  for (const call of fetch.mock.calls) {
    assert.equal(call.arguments[1].headers.Authorization, 'Bearer test-access-token');
  }
});

test('terminal decisions disable further review and JWT expiry is read as milliseconds', () => {
  assert.equal(isReviewable('UNDER_REVIEW'), true);
  for (const status of ['PROVISIONED', 'REJECTED', 'WITHDRAWN']) assert.equal(isReviewable(status), false);
  const payload = Buffer.from(JSON.stringify({ exp: 1900000000 })).toString('base64url');
  assert.equal(accessTokenExpiry(`test.${payload}.test`), 1900000000000);
  assert.equal(accessTokenExpiry('invalid'), undefined);
});
