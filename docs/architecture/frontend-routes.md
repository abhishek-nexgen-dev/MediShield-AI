# Frontend pages and routes by role

Use this reference to find existing Expo Router pages and plan the remaining screens. Web paths are relative to the app origin. Replace bracketed parameters such as `[applicationId]` with the record ID. The current route files are under [`apps/mobile/src/app`](../../apps/mobile/src/app).

**Available** means the page is implemented and makes real API requests where applicable. **Preview** means the page uses sample data or preview forms. **Planned** means the page has no current implementation. The [implementation plan](../../implementation_plan.md#8-client-application-implementation) and [navigation design](../../theme.md#10-application-routes-and-navigation) define the proposed workflows.

## Public and shared entry pages

| Page | Route | Status | Use |
| --- | --- | --- | --- |
| Home | `/` | Available | Public project homepage and entry links. The dashboard shown here is illustrative. |
| Explore | `/explore` | Available | Expo starter screen. |
| General sign-in | `/login` | Preview | Staff and patient sign-in entry. On web, links to Super Admin sign-in. |
| Password recovery | `/forgot-password` | Preview | Request form. Password reset and account verification still need an end-to-end flow. |
| Hospital registration | `/register-hospital` | Available | Hospital details and admin contact. Submits an onboarding application and shows its reference. |
| Workspace and hospital selection | Path to be assigned | Planned | Select an authorized role or hospital after sign-in. |
| Staff invitation and verification | Path to be assigned | Planned | Accept an invitation and complete account verification. |

## Super Admin

Role `PLATFORM_ADMIN`. The application review workspace is web-only and requires an active platform session. See the [onboarding API integration guide](hospital-registration-frontend.md#super-admin-review).

| Page | Route | Status | Use |
| --- | --- | --- | --- |
| Super Admin sign-in | `/platform/login` | Available | Starts a platform session through the dedicated sign-in API. |
| Platform dashboard | `/platform/dashboard` | Available | Sign-in landing page with API totals, recent applications, and hospital status. |
| Hospital applications | `/platform/hospital-applications` | Available | Lists applications in pages of 10 and filters them by status. |
| Application details and decision | `/platform/hospital-applications/[applicationId]` | Available | Shows the application, contact, status, and version. Records a review decision and reason and links to the provisioned hospital. |
| Hospitals | `/platform/hospitals` | Available | Filter and page through provisioned hospitals or enter a hospital ID to open its profile. |
| Hospital profile | `/platform/hospitals/[hospitalId]` | Available | View a single hospital’s profile, contact information, lifecycle status, and linked onboarding application. |
| Platform accounts | `/platform/users` | Planned | Account review, moderation, and restoration. |
| Platform audit | `/platform/audit` | Planned | Review platform audit events. |
| Platform settings | `/platform/settings` | Planned | Manage supported platform policies. |

## Hospital Admin

Role `HOSPITAL_ADMIN`. All pages are planned and scoped to the selected hospital.

| Page | Planned route |
| --- | --- |
| Operational overview | `/dashboard` |
| Hospital setup and activation readiness | `/admin/setup` |
| Departments | `/admin/departments` |
| Wards | `/admin/wards` |
| Beds | `/admin/beds` |
| Staff and credential review | `/admin/staff` |
| Invitations | `/admin/invitations` |
| Devices and assignments | `/admin/devices` |
| Hospital audit | `/admin/audit` |

## Receptionist and Ward Staff

All pages are planned. Reception coordinates intake and admissions. Ward staff use the assigned operational queue.

| Role | Page | Planned route |
| --- | --- | --- |
| `RECEPTIONIST` | Walk-in queue | `/reception/queue` |
| `RECEPTIONIST` | Patient lookup and registration | `/reception/register` |
| `RECEPTIONIST` | Admission coordination, bed assignment, and wristbands | `/reception/admissions` |
| `WARD_STAFF` | Assigned tasks and bed readiness | `/ward/tasks` |

## Doctor, Nurse, and Lab Technician

All clinical pages below are planned. Shared pages use hospital, assignment, and admission scope. The backend determines which actions each role can perform.

| Page | Planned web route | Intended roles |
| --- | --- | --- |
| Clinical overview and assigned patients | `/dashboard` | `DOCTOR`, `NURSE` |
| Ward, vitals, and alerts | `/wards/[wardId]` | Assigned `DOCTOR` and `NURSE` |
| Patient detail and verified timeline | `/patients/[patientId]` | Assigned `DOCTOR` and `NURSE` |
| Medication orders | `/admissions/[id]/orders` | `DOCTOR` manages orders. `NURSE` reads orders within scope. |
| Reports, upload, and verification | `/admissions/[id]/reports` | `LAB_TECH`, `DOCTOR`, and `NURSE` within their assigned permissions. |
| Lab report queue and history | Path to be assigned | `LAB_TECH` |
| Research results for an admission | `/admissions/[id]/research` | Research-authorized clinicians. |
| Discharge review and referral creation | `/admissions/[id]/discharge` | Assigned `DOCTOR` |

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

Roles `PATIENT` and `CAREGIVER`. The current patient preview is web-only and uses fictional records. Verified access and caregiver grants are planned.

| Page | Route | Status | Intended access |
| --- | --- | --- | --- |
| Patient dashboard | `/patient/dashboard` | Preview | Patient overview. |
| Medical records | `/patient/medical-records` | Preview | Released records. The plan uses `/patient/records` for this screen, but the current URL is `/patient/medical-records`. Scoped caregiver access is planned. |
| Medications | `/patient/medications` | Preview | Medication history by hospital. |
| Hospital medication list | `/patient/medications/[hospitalId]` | Preview | Prescriptions for one hospital in the demo. |
| Medication details | `/patient/medications/[hospitalId]/[medicationId]` | Preview | Prescription details and a QR code for the demo view. |
| Discharge summaries | `/patient/discharge-summaries` | Preview | Released discharge summary examples. |
| Signup and contact verification | `/patient/signup` | Planned | Patient creates and verifies an account. |
| Patient record linking | `/patient/link` | Planned | Patient requests or reviews an identity link. |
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
