# Hospital registration frontend

The `/register-hospital` route collects a hospital onboarding application in two steps. The same Expo Router screen serves web, Android, and iOS.

## Form steps

| Step | Required | Optional |
| --- | --- | --- |
| 1. Basic information | Hospital legal name, city | Display name, state or region |
| 2. Additional details | Admin contact name, email, password, confirmation | Registration number, registration authority, time zone, contact phone in international format |

**Next** uses Zod to validate the basic information. **Previous** returns to Step 1 and keeps values from both steps. **Submit application** validates both steps with Zod and sends a single request with the parsed values. The screen keeps the draft in memory while it is open and clears it after confirmation. Reloading starts a new draft.

## API and responses

The form sends JSON to `POST /api/v1/hospital/apply` without authentication or cookies. It trims contact and hospital details, preserves password characters, and leaves empty optional fields out of the request so the backend can apply its defaults. The backend handles the review and account activation lifecycle.

- A `201` with `data.application.id` displays the application reference and a pending-review message.
- Duplicate email and registration-number responses highlight the matching field on Step 2. Validation errors point to known fields and return users to Step 1 if basic information requires correction.
- A network failure, timeout, or unexpected response keeps the form open with its values so users can correct or retry the submission.

## Super Admin review

Open `/platform/login` from the web sign-in page. The Super Admin signs in through `POST /api/v1/platform/auth/login`. The workspace keeps the access token in memory and sends it as an Authorization bearer token. Reloading the browser or signing out clears the frontend session. A `401` or `403` from a protected request clears the visible application data and returns to sign-in.

| Web route | API call |
| --- | --- |
| `/platform/dashboard` | `GET /api/v1/platform/dashboard` and the first application page for recent applications |
| `/platform/hospital-applications` | `GET /api/v1/platform/hospital-applications?limit=10&offset=0`, with pagination and an optional status filter |
| `/platform/hospital-applications/:applicationId` | `GET /api/v1/platform/hospital-applications/:applicationId`, including the linked applicant account |
| Delete action on the applications list | `DELETE /api/v1/platform/hospital-applications/:applicationId` with the listed `expectedVersion` |
| Review action on application detail | `POST /api/v1/platform/hospital-applications/:applicationId/review` |

The reviewer selects a decision, supplies a reason, and confirms. The request includes the loaded `expectedVersion`. On a conflict or an unconfirmed write, the reviewer refreshes the application before retrying. Approval updates the visible applicant account status. Approval and rejection can trigger applicant emails on the backend. Use an isolated service with outbound mail disabled for testing.

The eye action opens application details. The trash action opens a confirmation and is disabled for provisioned applications. A confirmed deletion removes the application from the queue and dashboard counts while preserving its audit history. If the application changed or the result is uncertain, use **Refresh applications** before trying again.

## Local setup

Web development on `http://localhost:8081` uses `http://localhost:4000` by default. The backend `.env.example` includes both local Expo origins in `CORS_ALLOWED_ORIGINS`. For an older backend `.env`, append the Expo origin to the existing comma-separated list and restart the API. Start the backend with `pnpm dev` from `MediShield-AI-Backend`. With PostgreSQL running, `GET http://localhost:4000/health/ready` checks database connectivity.

For a different backend port, a native device, or a deployed build, set `EXPO_PUBLIC_API_URL` to the reachable API origin. For example, place `EXPO_PUBLIC_API_URL=http://192.168.1.10:4000` in `apps/mobile/.env.local` for a development server on that LAN address. Use an HTTPS origin for deployed builds. This setting is public and contains only the origin, without `/api/v1`. Restart Expo after changing the value.

Run the app with `pnpm web` and open `http://localhost:8081/register-hospital`. Use fictional information with an isolated backend for submission checks. Verify required fields, Next and Previous, password confirmation, a duplicate response, and the application reference after a successful submission.

## Code and tests

- [`HospitalRegistrationForm.tsx`](../../apps/mobile/src/features/auth/HospitalRegistrationForm.tsx) handles progress, draft values, and submission feedback.
- [`hospitalRegistration.ts`](../../apps/mobile/src/features/auth/hospitalRegistration.ts) defines field validation, request serialization, and response handling.
- Run `node --test apps/mobile/tests/hospital-registration.test.cjs` from the repository root with Node.js 24.
