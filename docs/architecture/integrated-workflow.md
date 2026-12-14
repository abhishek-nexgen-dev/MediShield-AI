# Integrated web workflow

This guide records what is available in the current web prototype, how to verify the handoffs with fictional data, and where to resume development. The frontend runs in Expo Router and the backend runs in Express with PostgreSQL.

## Current routes and API handoffs

| Role | Web routes | API and handoff |
| --- | --- | --- |
| Public applicant | `/register-hospital` | `POST /api/v1/hospital/apply` creates an application and a pending applicant. The form returns an application reference. |
| Super Admin | `/platform/login`, `/platform/dashboard`, `/platform/hospital-applications`, `/platform/hospital-applications/[applicationId]` | The platform APIs sign in the administrator, list applications, show details, and save a review decision. Approval provisions an active hospital and activates its administrator. The Super Admin can delete an unprovisioned application from the queue. [Platform API](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Platform/platform.api.doc.md) |
| Hospital staff | `/login` and the assigned workspace | `/api/v1/auth` handles staff login, current user, refresh, hospital selection, and logout. The selected hospital and role come from an active membership. [Authentication API](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Auth/auth.api.doc.md) |
| Hospital administrator | `/dashboard` | The hospital profile and `GET /api/v1/hospital-admin/dashboard` supply identity, active admission counts, occupancy, and recent activity for the selected hospital. |
| Receptionist | `/staff/reception`, `/reception/register`, `/reception/patients/new`, `/reception/patients/[patientId]` | The patient API looks up an exact local ID or MRN, reads intake demographics, and saves provisional records. Creation returns a local patient ID and MRN. A possible duplicate opens for review. [Reception API](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Patient/patient.api.doc.md) |
| Receptionist | `/reception/admissions?patientId=<id>`, `/reception/admissions` | Confirm the selected patient, request clinician approval, select an available bed in the approved ward, and save the admission. The active list displays the new admission ID. |
| Receptionist | `/reception/admissions/[admissionId]`, `/reception/patients/[patientId]` | Transfer a patient to a ready bed, review bed and visit history, and issue, reprint, or replace a wristband for an open admission. [Admission lifecycle](../../setup.md#transfer-discharge-and-visit-history) |
| Receptionist | `/reception/patients/[patientId]` | With the Fast2SMS sender and worker configured, reception can record opt-in, queue a WhatsApp notification, or schedule a reminder. [WhatsApp setup](../../setup.md#whatsapp-notifications-and-reminders) |
| Assigned doctor | `/doctor/admission-requests` | The assigned clinician can approve or decline an intake request for their ward. |
| Assigned doctor | `/doctor/admissions`, `/doctor/admissions/[admissionId]` | Draft, sign, and release a discharge summary and discharge a patient under the current assignment. |
| Assigned ward staff | `/ward/beds` | Mark a cleaned, unoccupied bed ready in an assigned ward. |
| Patient and authorized intake reviewer | `/patient-access`, `/reception/patients/[patientId]` | Patients verify their email and submit their own invitation. A permitted reviewer approves access to the exact hospital record. [Verified patient access](../../setup.md#verified-patient-access) |
| Hospital administrator and receptionist | `/wards`, `/beds` | The ward and bed APIs report effective occupancy and stored readiness. **Refresh** reloads the hospital snapshot. [Inventory API and fictional fixtures](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Hospital/ward-bed-inventory.api.doc.md) |
| Patient demo visitor | `/patient/dashboard`, `/patient/medical-records`, `/patient/medications`, `/patient/discharge-summaries` | The demo opens independently of the staff session and uses fictional records and sample documents. |

See the [route reference](frontend-routes.md) for the remaining workspace and preview routes.

## Reproduce the combined check

Start the API with a disposable PostgreSQL database and `MAIL_ENABLED=false`. Start Expo with the matching API origin and configure the exact Expo origin in the API’s `CORS_ALLOWED_ORIGINS`. Use fictional accounts throughout. See the [local setup guide](../../setup.md) and [backend environment example](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/.env.example).

1. Submit the two-step hospital form. Confirm the reference appears and the applicant cannot sign in while pending. Sign in as Super Admin, open the submitted application from the queue, approve it, and use the same applicant credentials to open the new hospital’s dashboard. Use separate fictional applications for rejection and deletion.
2. Seed one receptionist assignment and fictional bed inventory in the newly approved hospital. Keep a second hospital available to the same receptionist. Use the [inventory fixture](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Hospital/__tests__/fixtures/ward-inventory.sql) as a reference. Staffing and inventory setup are fixture steps for this check.
3. Sign in as the receptionist and choose the approved hospital. Create a fictional patient, record the displayed patient ID and MRN, and confirm **Continue to admission** reloads the same patient. Open **View available beds** and verify it shows that hospital’s inventory. Change a fictional ready bed to cleaning and refresh the view.
4. Expire the short-lived access cookie and reopen reception. Verify session refresh restores the hospital. Look up the new patient by MRN. Switch hospitals and verify lookup returns no match and a direct request for the original detail returns `404`.
5. Open the patient dashboard from the same browser. Verify that the synthetic demo has its own access gate and opens its dashboard, records, medications, and discharge summaries.

Run these checks before publishing changes to either app.

| Repository | Commands |
| --- | --- |
| Frontend | `node --test apps/mobile/tests/*.test.cjs`, `pnpm --filter @medishield/mobile exec tsc --noEmit`, Expo ESLint, and `pnpm --filter @medishield/mobile exec expo export --platform web` |
| Backend | `pnpm test --runInBand` and `pnpm lint` |

## Verification results

Verified on 13 December 2026 with frontend `bda3a1c` and backend `4fb8c49`, using Chromium, a disposable PostgreSQL database, and fictional data.

| Check | Result |
| --- | --- |
| Combined public, onboarding, and operations workflows | Passed. Tested registration validation, pending-account access, Super Admin approval, rejection, and deletion, and administrator sign-in to the newly provisioned hospital. A receptionist at that same hospital created a patient, opened the admission handoff and available beds, refreshed after a readiness change, and found the registered patient by MRN after staff session refresh. Switching hospitals hid the original patient. |
| Patient registration edge cases | Passed. Retried a lost response, reviewed a possible duplicate, submitted matching registrations concurrently from two accounts, and verified rollback after a failed hospital-link insert. |
| Inventory edge cases | Passed. Checked inactive and empty wards, separate readiness and occupancy, cursor pagination, no available beds, error retry, hospital switching, and denied access for another staff role. |
| Public pages and patient demo | Passed. Checked Home and Explore, the password recovery preview, and the independent demo access gate, vitals chart, medical records, medications, and discharge summaries. |
| Repository checks | Passed. 75 backend tests, four frontend test files, frontend TypeScript, frontend and backend ESLint, and production web export. Expo loaded the Android and iOS configuration. Native device runs remain pending. |

On 14 December 2026 the admission workflow passed its Chromium and disposable PostgreSQL checks. These covered assigned clinician approval, hospital isolation, the active list, duplicate submission, a two-staff race for one bed, and refresh after a stale bed selection. PostgreSQL also passed the upgrade and restart check on the previous schema. The repository checks passed with 82 backend tests, four frontend test files, TypeScript, ESLint, and web export.

The admission wristband workflow passed Chromium and disposable PostgreSQL checks for the browser print document, same-code reprinting, concurrent issuance, replacement, expiry, closure, audit, and hospital isolation. The repository checks passed with 96 backend tests, four frontend test files, TypeScript, ESLint, and production web export. Physical printer verification remains pending.

The transfer and discharge workflow passed Chromium and disposable PostgreSQL checks for concurrent transfers, access scope, dose review guards, immutable signed summaries, idempotent discharge and release, preserved visit history, wristband and device closure, and ward staff returning a cleaned bed to availability. The repository checks passed with 100 backend tests, four frontend test files, TypeScript, ESLint, and production web export.

Verified patient access passed Chromium and disposable PostgreSQL checks with a local SMTP inbox. Coverage included email verification, unlinked sessions, reviewer permissions, cross-account and cross-hospital denials, missing email on an older record, approval, rejection, refresh, revocation, and sign-out. The schema upgrade preserved existing visits and the row-level checks passed under a non-superuser. The repository checks passed with 104 backend tests, four frontend test files, TypeScript, ESLint, and production web export.

## Next delivery checkpoint

The next task is **Connect the patient dashboard and visit history**. Live clinical records, native staff sign-in, and password recovery UI integration remain pending. See the [frontend to-do](../../todo.md#follow-on-milestone-from-admission-to-the-patient-portal).
