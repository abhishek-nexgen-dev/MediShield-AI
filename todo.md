# Frontend delivery to-do

[README](README.md) · [Setup](setup.md) · [Frontend routes](docs/architecture/frontend-routes.md) · [Architecture](folder-structure.md) · [Security](security.md)

Checked items reflect what is implemented for the scope described. A checked **Preview** item is complete as a demo with synthetic data. The live integration has its own unchecked task. Backend dependencies are listed with the frontend tasks that need them.

## Completed frontend work

- [x] Build the public homepage and hospital registration. The two-step registration form validates input with Zod, sends the application to the backend, and displays its reference.
- [x] Build Super Admin sign-in and the platform dashboard with live totals and recent applications.
- [x] Build the Super Admin applications queue with status filtering, pagination, and a View action.
- [x] Show application details, submitted contact, and applicant account. Support review decisions with a reason and version check, and display the updated applicant status after approval.
- [x] Add confirmed deletion for unprovisioned applications. The queue refreshes after deletion and the backend keeps review and audit history. See the [onboarding integration guide](docs/architecture/hospital-registration-frontend.md#super-admin-review).
- [x] Add reception’s Fast2SMS WhatsApp opt-in, on-demand notifications, scheduled reminders, and cancellation. Verified with a mocked provider and isolated PostgreSQL. Live delivery requires a configured sender and approved utility templates. See the [WhatsApp setup](setup.md#whatsapp-notifications-and-reminders).
- [x] **Preview.** Build the native sign-in and password recovery forms.
- [x] **Preview.** Build the web patient dashboard with synthetic visits and vitals, medical records with sample PDFs, medications grouped by hospital with a demo detail QR, and discharge summaries. See the [setup and verification guide](setup.md).

## Foundation

- [x] Bootstrap Expo Router and TypeScript with Home and Explore routes.
- [x] Move the Expo starter into `apps/mobile`, share the pnpm lockfile at the root, and scaffold feature directories for mobile, web, and the API.
- [x] Verify workspace installation, Home and Explore HTTP responses, web export, and native configuration loading. See the [verification baseline](setup.md#verification-baseline).
- [x] Resolve the starter web tab ref mismatch and use Expo Router for the current web UI and React Native app.
- [ ] Add CI for frozen installation, TypeScript, lint, frontend regression tests, and production web export.

## Next milestone from staff sign-in to patient admission

This milestone is complete. The next task is **Connect the patient dashboard and visit history** in the follow-on milestone below.

1. [x] **Connect web staff sign-in and restore the selected hospital session.** The staff flow uses login, current user, refresh, and sign-out APIs. Verified direct routing for one hospital, selection and switching for multiple hospitals, invalid credentials, refresh after access cookie expiry, rejection of expired sessions, and sign-out in Chromium against isolated PostgreSQL. See the [staff routes](docs/architecture/frontend-routes.md#hospital-staff-workspaces).
2. [x] **Build the hospital dashboard.** The hospital admin page shows live active admissions, occupancy, available beds, and recent activity for the selected hospital. Verified loading, error and retry, a populated hospital, an empty hospital, hospital switching, and role restrictions in Chromium with fictional records in isolated PostgreSQL.
3. [x] **Build patient search and patient details for reception.** The web workflow uses hospital-scoped APIs for exact patient ID or MRN lookup and intake demographics. Verified known, missing, ambiguous, archived, and out-of-scope records, detail retry, hospital switching, and logout in Chromium against isolated PostgreSQL. See the [reception routes](docs/architecture/frontend-routes.md#receptionist-and-ward-staff).
4. [x] **Build Create Patient.** The reception form saves provisional demographics, returns a hospital patient ID and MRN, and passes the ID to the admission handoff. Verified validation, duplicate review, a lost-response retry, concurrent registrations, rollback, and hospital isolation in Chromium against isolated PostgreSQL. Bed assignment and admission submission are tracked below.
5. [x] **Build the ward and bed availability views.** Hospital administrators and receptionists can see occupancy by ward and filter bed readiness in the selected hospital. Verified live readiness changes, zero available beds, inactive wards, pagination, errors, role checks, and hospital switching in Chromium with the repeatable fictional PostgreSQL fixture.
6. [x] **Build Admit Patient and the active admissions list.** Reception confirms the hospital patient record, an assigned doctor approves the requested ward, and reception selects an available bed and receives the admission ID. Chromium and isolated PostgreSQL verified a successful admission, an idempotent retry, hospital isolation, and two authorized receptionists competing for one bed. Exactly one admission and assignment were saved. The losing request kept its approval and reception was prompted to refresh availability.
7. [x] **Add admission wristband printing and reprinting.** Reception can issue, print, reprint, and replace a wristband from the saved admission. Chromium and isolated PostgreSQL verified the print document, same-code reprints, one band per concurrent issuance, replacement, expiry, closed admissions, audit, and hospital isolation. See the [wristband setup](setup.md#admission-wristbands).

## Follow-on milestone from admission to the patient portal

- [x] **Build transfer, discharge, and visit history.** Reception transfers patients and sees hospital visit and bed history. Assigned doctors draft, sign, discharge, and release a summary. Ward staff mark unoccupied cleaning beds ready. Chromium and isolated PostgreSQL verified competing transfers to one bed, scope checks, unresolved-dose blocking, discharge retry, preserved assignments, wristband revocation, and cleaning before return to availability. See the [lifecycle setup](setup.md#transfer-discharge-and-visit-history).
- [x] **Connect verified patient sign-in and record linking.** The web portal verifies the patient's email and starts with no record access. An authorized hospital reviewer verifies the local record, invites the intended patient, and approves the resulting request. Chromium and PostgreSQL verified expired codes, unlinked accounts, wrong recipients, reviewer scope, approval, rejection, revocation, refresh, and sign-out. See [verified patient access](setup.md#verified-patient-access).
- [ ] **Connect the patient dashboard and visit history.** Replace synthetic visits and dashboard totals with data scoped to the verified patient. Test a patient with no visits, an active admission, and a released discharge summary.
- [ ] **Connect medical records, prescriptions, and discharge summaries.** Replace sample files and medication history with released records from patient-scoped APIs. Verify that a patient can download a released document and an unreleased document stays unavailable.
- [ ] **Build patient sharing and correction requests.** Connect caregiver grants and revocation, and let patients request corrections to released records. Depends on grant and correction APIs. Verify expired and revoked access. Keep the demo sharing form labeled until the live flow is complete.

## Remaining frontend workspaces

- [ ] **Hospital administration.** Build setup, department and ward management, bed configuration, staff invitations and credential review, device assignment, and hospital audit views. Connect hospital-scoped administrative endpoints as each screen is picked up.
- [ ] **Reception and ward operations.** Build the walk-in queue, admission follow-up, ward task queue, and bed readiness views. Verify each role only sees its assigned actions and records.
- [ ] **Doctor, nurse, and lab workspaces.** Build assigned-patient worklists and connect the medication, vital signs, alert, report, and handoff workflows below. Verify assignment and admission permissions in each workflow.
- [ ] **Account recovery.** Connect the preview form to password recovery and reset. Verify expired or invalid tokens and a completed sign-in after reset.
- [ ] **Super Admin follow-ups.** Build accounts, audit, and settings screens where supported by the platform API. Verify access with platform and hospital accounts.

## When a frontend task is ready

1. Pick one unchecked task and confirm its API dependencies, role access, and test data. Use [Frontend routes](docs/architecture/frontend-routes.md) for route status.
2. Implement the screen and connect its API. Test the successful path and the relevant validation, authorization, or conflict cases with fictional records.
3. Run the frontend tests, TypeScript, lint, and production web export with the [setup commands](setup.md). For a new or updated API integration, run the affected backend tests and verify the end-to-end flow against an isolated backend. Record the verification and then check off the task.

## Prototype synthetic workflows

Work through these in order so each demo step has the data it needs.

- [ ] **Reserve and confirm a scheduled dose.** Require patient and medication matches and an active order. Concurrent scans may reserve the dose once. A retry after a lost response returns the existing result and a replay cannot create a second administration. Cover wrong patient, wrong product, expired reservation, and offline status.
- [ ] **Stream readings and acknowledge an alert.** Run a repeatable Python simulation, then optionally use an ESP32/MAX30102 node. Log a synthetic deterioration event. Verify duplicate messages, stale readings, escalation after timeout, acknowledgment, and visibility of delivery failures.
- [ ] **Capture notes and review reports.** Prepare two or three digital reports and one paper example. Show the source beside uncertain fields. Ask staff to confirm the patient, time, and content of Hindi, Hinglish, and English voice drafts.
- [ ] **Review a handoff.** Generate a briefing that includes the last recorded dose, next scheduled dose, pending tasks, and outstanding alerts. Capture the incoming nurse's acknowledgment.
- [ ] **Redeem a referral and check citations.** Sign in as the intended recipient, open the scoped timeline, and retrieve a cited detail. Verify missing evidence, expired or revoked grants, and denial of cross-patient and cross-organization requests.

## Research and final-year submission

- [ ] Version the selected FHIR mappings and trace each mapped field to verified source evidence.
- [ ] Extend report ingestion to supported digital PDFs, DICOM, and HL7/XML. Compare PaddleOCR and a vision model for paper reports and route discrepancies to human review.
- [ ] Evaluate handoff completeness, extraction accuracy, voice correction effort, retrieval citation accuracy, and abstention using a documented rubric.
- [ ] Evaluate NEWS2 and task-appropriate deterioration or diagnostic baselines using permitted datasets and patient-level splits. Candidate sources include MIMIC-IV/PhysioNet, RSNA intracranial hemorrhage CT, PTB-XL/MIT-BIH, and CBIS-DDSM. Confirm imaging and reference labels for fatty-liver severity, and evaluate ILPD separately for tabular liver prediction.
- [ ] Evaluate interaction rules, pre-surgical advisories, and longitudinal risk as separate tasks. Review the rule sources, output limits, and review workflows with clinical advisors.
- [ ] Record dataset version, cohort, split, baseline, model version, precision, recall, F1, and AUROC where appropriate. Compare models within the same task and data split.
- [ ] Add system and data-flow diagrams, an entity relationship diagram, synthetic screenshots, results tables, and IEEE-style references. Verify publication details for the team's cited article.

### PRD benchmark targets

| Benchmark | Target | Record during evaluation |
| --- | --- | --- |
| Dose validation | < 300 ms | Time from server receipt of scan validation to its response. Report median and p95 under concurrent scans. |
| Telemetry alert | < 2 s | Time from simulated sensor event to visible alert. Include load, network conditions, and delivery failures. |
| Voice draft | < 3 s | Time from finished capture to visible draft. Include audio length and language. |
| Patient lookup | < 1 s | API lookup time with the record count and query scope. |
| Report extraction | > 99.5% | Define correct fields, numerator, denominator, and coverage. Report before and after human review. |

Measure RAG response latency and handoff review time with the same level of detail. Publish measured results and deviations alongside the targets.

## Production review

- [ ] Add isolated service identities and verify access boundaries for API, realtime, storage, jobs, and retrieval using the [security verification table](security.md#verification).
- [ ] Run migration and restore drills. Verify recovery from duplicate or delayed events, broker disconnects, worker outages, and failed alert delivery.
- [ ] Document operational owners, escalation contacts, recovery and retention policies, and deployment gates. Obtain the relevant privacy, clinical, institutional, and regulatory review before a real-data pilot.
