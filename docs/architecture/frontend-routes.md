# Frontend pages and routes by role

Use this reference to find existing Expo Router pages and plan the remaining screens. Web paths are relative to the app origin. Replace bracketed parameters such as `[applicationId]` with the record ID. The current route files are under [`apps/mobile/src/app`](../../apps/mobile/src/app).

**Available** means the page is implemented and makes real API requests where applicable. **Preview** means the page uses sample data or preview forms. **Planned** means the page has no current implementation. The [implementation plan](../../implementation_plan.md#8-client-application-implementation) and [navigation design](../../theme.md#10-application-routes-and-navigation) define the proposed workflows.

## Public and shared entry pages

| Page | Route | Status | Use |
| --- | --- | --- | --- |
| Home | `/` | Available | Public project homepage and entry links. The dashboard shown here is illustrative. |
| Explore | `/explore` | Available | Expo starter screen. |
| Hospital staff sign-in | `/login` | Available on web | Sign in with an active hospital assignment. Links to the separate Super Admin sign-in. Native sign-in is a preview. |
| Password recovery | `/forgot-password` | Preview | Request form. Password reset and account verification still need an end-to-end flow. |
| Hospital registration | `/register-hospital` | Available | Hospital details and admin contact. Submits an onboarding application and shows its reference. |
| Staff hospital selection | `/login` and `/staff/[workspace]` | Available on web | Staff with more than one active hospital choose from their memberships. They can switch from the workspace. |
| Staff invitation and verification | Path to be assigned | Planned | Accept an invitation and complete account verification. |

## Super Admin

Role `PLATFORM_ADMIN`. The application review workspace is web-only and requires an active platform session. See the [onboarding API integration guide](hospital-registration-frontend.md#super-admin-review).

| Page | Route | Status | Use |
| --- | --- | --- | --- |
| Super Admin sign-in | `/platform/login` | Available | Starts a platform session through the dedicated sign-in API. |
| Platform dashboard | `/platform/dashboard` | Available | Sign-in landing page with API totals, recent applications, and hospital status. |
| Hospital applications | `/platform/hospital-applications` | Available | Lists and filters applications in pages of 10. The Actions column opens application details or removes unprovisioned applications after confirmation. |
| Application details and decision | `/platform/hospital-applications/[applicationId]` | Available | Shows the application, submitted contact, applicant account, status, and version. Records a review decision and reason. |
| Platform accounts | `/platform/users` | Planned | Account review, moderation, and restoration. |
| Platform audit | `/platform/audit` | Planned | Review platform audit events. |
| Platform settings | `/platform/settings` | Planned | Manage supported platform policies. |

## Hospital staff workspaces

The current staff landing pages show the signed-in account, active hospital, and role. Each route restores the server session on reload and offers sign-out. Operational views and clinical worklists are tracked below.

| Role | Available web route |
| --- | --- |
| `HOSPITAL_ADMIN` | `/dashboard` (also redirects from `/staff/hospital-admin`) |
| `RECEPTIONIST` | `/staff/reception` |
| `WARD_STAFF` | `/staff/ward` |
| `DOCTOR` | `/staff/doctor` |
| `NURSE` | `/staff/nursing` |
| `LAB_TECH` | `/staff/lab` |

## Hospital Admin

Role `HOSPITAL_ADMIN`. The operational dashboard is available on web at `/dashboard` and uses API data for the selected hospital. It shows active admissions, occupancy, available beds, and recent admission and discharge activity. The [shared inventory views](#ward-and-bed-inventory) are available from the dashboard. The administration pages below are planned.

| Page | Planned route |
| --- | --- |
| Hospital setup and activation readiness | `/admin/setup` |
| Departments | `/admin/departments` |
| Wards | `/admin/wards` |
| Beds | `/admin/beds` |
| Staff and credential review | `/admin/staff` |
| Invitations | `/admin/invitations` |
| Devices and assignments | `/admin/devices` |
| Hospital audit | `/admin/audit` |

## Receptionist and Ward Staff

Reception coordinates intake and admissions. Ward staff use the assigned operational queue.

| Role | Page | Route | Status |
| --- | --- | --- | --- |
| `RECEPTIONIST` | Patient search by hospital patient ID or MRN | `/reception/register` | Available on web. Open **Find a patient** from `/staff/reception`. |
| `RECEPTIONIST` | Patient details and visit history | `/reception/patients/[patientId]` | Shows local demographics and visit history. WhatsApp opt-in, notifications, and reminders require backend configuration. |
| Authorized intake reviewer | Patient portal invitations and review | `/reception/patients/[patientId]` | The **Patient portal linking** section uses a hospital membership with `PATIENT_PORTAL_REVIEW`. It supports verified contact, invitation, review, and revocation. |
| `RECEPTIONIST` | Create Patient | `/reception/patients/new` | Available on web. Creates a provisional record and returns its hospital patient ID and MRN. Possible matches require review. |
| `RECEPTIONIST` | Walk-in queue | `/reception/queue` | Planned |
| `RECEPTIONIST` | Admit Patient | `/reception/admissions?patientId=<id>` | Requests clinician approval and allows bed assignment in the approved ward. Shows the admission ID after saving. |
| `RECEPTIONIST` | Active admissions | `/reception/admissions` | Lists the hospital’s active and discharge-pending admissions with current bed assignments. |
| `RECEPTIONIST` | Admission details, bed transfer, and wristband | `/reception/admissions/[admissionId]` | Shows the saved admission and bed history. Supports bed transfer and wristband printing, reprinting, and replacement for an open admission. |
| `WARD_STAFF` | Beds awaiting cleaning | `/ward/beds` | Lists unoccupied beds in cleaning in assigned wards. Ward staff can mark a cleaned bed ready. |
| `WARD_STAFF` | Assigned tasks and bed readiness | `/ward/tasks` | Planned |

## Ward and bed inventory

Hospital administrators and receptionists can open these read-only web pages from their workspace. Counts and beds belong to the current hospital.

| Page | Route | Use |
| --- | --- | --- |
| Ward occupancy | `/wards` | Shows occupied, available, cleaning, maintenance, and out-of-service bed counts in active wards. |
| Bed availability | `/beds` | Shows active beds and supports ward and status filters. The out-of-service filter includes all beds marked out of service, including beds that still have an open assignment. |

## Doctor, Nurse, and Lab Technician

Doctors assigned to a ward can review its assigned intake requests at `/doctor/admission-requests` from the doctor workspace.

The doctor workspace lists assigned admissions at `/doctor/admissions`. At `/doctor/admissions/[admissionId]`, the doctor can review bed history, save and sign a discharge summary, discharge the patient, and release the signed summary for patient access. Access uses an admission or ward assignment.

The remaining clinical pages below are planned. Shared pages use hospital, assignment, and admission scope. The backend determines which actions each role can perform.

| Page | Planned web route | Intended roles |
| --- | --- | --- |
| Clinical overview and assigned patients | `/dashboard` | `DOCTOR`, `NURSE` |
| Ward, vitals, and alerts | `/wards/[wardId]` | Assigned `DOCTOR` and `NURSE` |
| Patient detail and verified timeline | `/patients/[patientId]` | Assigned `DOCTOR` and `NURSE` |
| Medication orders | `/admissions/[id]/orders` | `DOCTOR` manages orders. `NURSE` reads orders within scope. |
| Reports, upload, and verification | `/admissions/[id]/reports` | `LAB_TECH`, `DOCTOR`, and `NURSE` within their assigned permissions. |
| Lab report queue and history | Path to be assigned | `LAB_TECH` |
| Research results for an admission | `/admissions/[id]/research` | Research-authorized clinicians. |
| Referral creation | Path to be assigned | Assigned `DOCTOR` |

### Native nursing screens

The plan defines these screens without fixed Expo paths. All are planned.

| Screen | Use |
| --- | --- |
| Login and hospital selection | Start an authorized nursing session. |
| Ward Home and tasks | Review assigned, overdue, and blocked work. |
| Patient detail | Check the assigned patient and encounter context. |
| Scanner | Resolve wristband and medication codes and confirm the authorized dose workflow. |
| Medication schedule | Review due, administered, and missed doses. |
| Vitals and alerts | Monitor assigned patients and acknowledge alerts. |
| Voice logger | Record, review, and save notes. |
| Shift handoff | Review the handoff and acknowledge outstanding work. |
| Offline sync | Check pending notes, retries, and sync conflicts. |

## Patient and Caregiver

Roles `PATIENT` and `CAREGIVER`. Verified account access is available on web. The clinical preview uses fictional records. Caregiver grants are planned.

| Page | Route | Status | Intended access |
| --- | --- | --- | --- |
| Patient dashboard | `/patient/dashboard` | Preview | Patient overview. |
| Medical records | `/patient/medical-records` | Preview | Released records. The plan uses `/patient/records` for this screen, but the current URL is `/patient/medical-records`. Scoped caregiver access is planned. |
| Medications | `/patient/medications` | Preview | Medication history by hospital. |
| Hospital medication list | `/patient/medications/[hospitalId]` | Preview | Prescriptions for one hospital in the demo. |
| Medication details | `/patient/medications/[hospitalId]/[medicationId]` | Preview | Prescription details and a QR code for the demo view. |
| Discharge summaries | `/patient/discharge-summaries` | Preview | Released discharge summary examples. |
| Verified patient sign-in and signup | `/patient-access` | Available on web | Patient verifies their email and signs in with a patient session. |
| Patient record linking | `/patient-access` | Available on web | Patient submits a hospital invitation and can open an approved link in their own account. |
| Sharing and caregiver grants | `/patient/sharing` | Planned | Patient reviews, creates, or revokes record access. The records page has a sharing form preview. |
| Correction requests | `/patient/corrections` | Planned | Patient requests a correction and tracks the outcome. |
| Account and caregiver access | `/patient/access` | Planned | Patient account recovery and caregiver invitation or grant access. |

## Receiving Doctor, Researcher, and service identities

| Role | Page | Route | Status |
| --- | --- | --- | --- |
| `REFERRAL_DOCTOR` | Referral verification, scoped timeline, and cited clinical assistant | `/referral` | Planned |
| `RESEARCHER` | Approved research runs, datasets, and evaluation | `/research/*` with child paths to be assigned | Planned |
| Device or background service | Machine access through service protocols | No frontend page | Service identity |

## Authorization and local access

Use the backend to enforce role, hospital membership, patient assignment, and any consent or grant for each request. Frontend route visibility helps navigation. The platform application pages also require their API-backed session before loading application details. See the [local setup guide](../../setup.md) for the Expo origin and the [onboarding guide](hospital-registration-frontend.md#local-setup) for API configuration.
