# Local development setup

[README](README.md) · [Architecture](folder-structure.md) · [Frontend routes](docs/architecture/frontend-routes.md) · [Backlog](todo.md) · [Security](security.md)

These steps run the public homepage on web and in the native Home tab in [`apps/mobile`](apps/mobile). The homepage needs no environment file, database, cloud account, or device credentials. For the combined onboarding and staff check, use the [integrated web workflow](docs/architecture/integrated-workflow.md).

## Prerequisites

| Tool | Requirement |
| --- | --- |
| Node.js | 24.3 or newer in the 24.x line, per the checked-in React Native version's engine range. |
| pnpm | 11.13.0, pinned in the root [package manifest](package.json). |
| Target | A browser for web. Use a running Android emulator for Android, or macOS with Xcode and an installed iOS simulator. |

## Start the app

Open a terminal in the repository root, in the directory containing [`pnpm-workspace.yaml`](pnpm-workspace.yaml). Install from the root to use the shared lockfile. The root scripts forward to the `@medishield/mobile` workspace.

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm web
```

Open the URL printed in the terminal. Verify that the MediShield AI homepage displays the synthetic ward dashboard. Try the theme selector and FAQ. Open Log In from the homepage, then follow Forgot password? from the sign-in page. Use sample values to check validation and the prototype submission messages. Open Register Hospital to try the two-step form and follow the [frontend setup for live submission](docs/architecture/hospital-registration-frontend.md). Use `/explore` to check the starter Explore route. Stop the dev server with Ctrl+C.

On Android or iOS, open the **Home** tab to see the same project content in a native layout. The native homepage follows your device theme. If an existing development session still shows the Expo welcome screen, reload the app after restarting Metro with `pnpm start --clear`.

| Command | Purpose |
| --- | --- |
| `pnpm start` | Start Metro and choose a development target from the terminal. |
| `pnpm android` | Launch the app on a running Android emulator or configured device. |
| `pnpm ios` | Launch the app on an iOS simulator on macOS. |
| `pnpm --filter @medishield/mobile exec tsc --noEmit` | Run the mobile app's TypeScript check. See the current result below. |
| `pnpm lint` | Run Expo's lint entry point. First use may install ESLint dependencies and create configuration, which should be reviewed before committing. |

To verify web bundling, run `pnpm --filter @medishield/mobile exec expo export --platform web`. Expo Router uses server output mode and writes the export to `apps/mobile/dist` by default. Use the dev server for the tab navigation smoke test.

The starter includes [`reset-project`](apps/mobile/scripts/reset-project.js), which replaces the sample routes and can move or delete starter files inside `apps/mobile`. Normal development starts with the existing routes.

## NativeWind and Tailwind

The Expo workspace pins NativeWind 4.2.7 and Tailwind CSS 3.4.17. Metro reads the Tailwind directives from [`src/global.css`](apps/mobile/src/global.css). Style homepage components with utility classes. Shared theme and layout classes live in [`styles.ts`](apps/mobile/src/features/home/styles.ts), and [`tailwind.config.js`](apps/mobile/tailwind.config.js) defines the semantic color utilities and web fonts.

The [NativeWind compatibility patch](patches/react-native-css-interop@0.2.7.patch) removes the automatic registration of React Native's deprecated `ImageBackground`. Run `node --test apps/mobile/tests/nativewind-interop.test.cjs` from the root to verify the remaining image and view registrations. Restart Expo with `pnpm web --clear` after changing Tailwind, Babel, or Metro configuration.

## Hospital staff sign-in

Open `/login` on the web app. The API must allow the exact Expo origin in `CORS_ALLOWED_ORIGINS`. Use the same hostname for Expo and the API in local development, such as `localhost` for both. An account needs an active membership in an active hospital.

Check with a fictional account assigned to one hospital and another account with different roles at two hospitals. Sign in, choose an authorized hospital, reload the workspace, then switch hospitals and confirm the role changes. Try an invalid password and an expired session. Sign out and confirm direct access to a staff page returns to sign-in. See [staff routes](docs/architecture/frontend-routes.md#hospital-staff-workspaces).

With an active hospital administrator assignment, `/dashboard` loads the hospital profile and operational totals from the API. Verify the counts against a fictional hospital with active admissions and ready, occupied, and cleaning beds. Switch to an empty hospital and verify its empty state. A staff member with a different role is routed to their workspace.

### Reception patient lookup

Sign in as a receptionist and open **Find a patient**. Use a fictional patient’s full MRN or hospital patient ID. Open the result and verify the local ID, date of birth, contact details, and identity status. If two records in the selected hospital share an MRN after case folding, use the confirmed hospital patient ID. Switch hospitals and verify the previous hospital’s record is unavailable and the search page opens for the newly selected hospital.

### Create Patient and admission handoff

From patient search, choose **Create patient**. Use fictional demographics and an optional contact number in international format. After saving, verify the hospital patient ID and MRN, then choose **Continue to admission** and confirm the same patient is selected. Try registering the same name and date of birth with a new request. Verify the possible match opens for review and that the hospital still has one record.

### Admit Patient and active admissions

In the disposable database, use a fictional hospital with a receptionist, a doctor with an active ward assignment, and two available beds. From the selected patient’s admission page, confirm identity, select that ward, and request clinician approval. In a separate browser session, sign in as the assigned doctor, open **Admission requests**, and approve. Back in reception, refresh the admission status, select a bed in the approved ward, and admit the patient. Confirm the same admission ID appears in **Active admissions**. Try two approved patients and two receptionist sessions on the same bed. One should save and the other should be prompted to refresh availability.

### Admission wristbands

Set a stable `WRISTBAND_TOKEN_KEY` of at least 32 characters on the backend and restart the API. `WRISTBAND_TTL_HOURS` defaults to 168 hours.

Sign in as reception and choose **View admission** from **Active admissions**. Select **Generate wristband** and **Print wristband**. Check that the browser print document contains the label and QR. Reload the details page, select **Prepare reprint**, and compare the QR with the original. **Replace wristband** requires confirmation and deactivates the old code. Use a second hospital session to verify that the admission detail and code are out of scope. See the [admission API guide](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Admission/admission.api.doc.md#admission-details-and-wristbands).

### Transfer, discharge, and visit history

1. As reception, open a fictional admission, select **Transfer bed**, choose a ready bed, and confirm with a reason. Check that the admission ID stays the same and **Bed assignment history** shows both placements.
2. As a doctor assigned to the current ward or admission, open **Assigned admissions**. Create and edit a draft, review the saved content, sign, and confirm discharge. Try signing with a scheduled fictional dose and verify that the API requires review before signing. After discharge, review and release the signed patient copy.
3. As reception, verify the closed visit remains in **Visit history** and its wristband no longer resolves. The recorded summary release is available for future verified patient access.
4. Verify that the vacated bed is unavailable. As ward staff assigned to that ward, open **Beds awaiting cleaning** and mark the bed ready. Refresh **Bed availability** as reception and confirm it can be assigned again.

See the [admission API guide](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Admission/admission.api.doc.md#transfer-discharge-and-visit-history).

### Ward and bed inventory

As a hospital administrator or receptionist, open **Ward occupancy** or **Bed availability**. In the fictional hospital, compare the ward totals against the bed list and try the **Available** and **Out of service** filters. Change a fictional bed’s readiness in the isolated development database and select **Refresh**. Switch to a hospital with no available beds and verify the empty state and hospital scope. The [backend inventory fixture](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/Hospital/__tests__/fixtures/ward-inventory.sql) sets up both scenarios.

### WhatsApp notifications and reminders

Open a patient’s details in reception and locate **WhatsApp notifications**. With Fast2SMS configured on the backend and the worker running, record the patient’s opt-in for the mobile number on file. Choose **Queue notification** or enter a future local time and choose **Queue reminder**. Use **Refresh WhatsApp** to see the queue, cancel pending messages, or record when the patient withdraws opt-in. Backend setup lives in `src/api/v1/WhatsApp/whatsapp.api.doc.md` in the backend repository.

## Verified patient access

Open **Patient Portal** in the homepage footer or visit `/patient-access`. Configure backend SMTP and give the authorized receptionist a `PATIENT_PORTAL_REVIEW` membership permission at the fictional hospital. Use a local SMTP inbox for tests. See the [backend setup and API reference](https://github.com/abhishek-nexgen-dev/MediShield-AI-Backend/blob/main/src/api/v1/PatientPortal/patient-portal.api.doc.md#local-configuration).

1. Create a patient account with a fictional email address, enter the code from the inbox, and choose a password. Sign in and verify the account has zero hospital links.
2. Sign in as the reviewer and open the patient's existing hospital record. In **Patient portal linking**, enter the reference for the hospital's identity check and confirm the patient and their own email. The reviewer can supply the independently verified email if the record lacks one. Send the invitation.
3. Sign in as the intended patient and submit the hospital invitation code. Verify that the request is pending and no record is accessible before hospital approval. Try the same code from a second patient account and check that it is refused.
4. Refresh the reviewer's page, confirm the exact patient and account match, and approve. Refresh the patient account and open its verified link. Revoke it from the reviewer page and verify the account no longer has access to it.

The verified portal currently shows the linked hospital and patient identity. Clinical visits and released documents have their own integration tasks.

## Patient portal demo

Open **Explore the demo** from the verified patient portal entry, or browse to `/patient/dashboard`. The sidebar links to Medical Records, Medications, and Discharge Summaries. Select **Open synthetic demo** to start. The demo uses fictional records, sample PDF files and a per-tab session preference. Logging out closes the demo session.

Medications are grouped by hospital. The hospital eye icon opens all prescriptions for that hospital, and the eye icon on a prescription opens its details. Each view generates a QR code locally. The code contains the URL for that synthetic demo view. A new browser still shows the demo access gate. To scan from a phone during development, open the portal using the Expo server’s LAN address before displaying the QR code.

Upload and sharing previews demonstrate the forms and keep submission disabled. The fixture PDFs contain no patient identifiers or clinical results.

Run the regression checks from the repository root with Node.js 24.

```sh
node --test apps/mobile/tests/*.test.cjs
pnpm --filter @medishield/mobile exec tsc --noEmit
pnpm --filter @medishield/mobile exec expo export --platform web
```

The patient tests check combined filters, date boundaries, sorting, pagination, document fixtures, offline failures and cancellation. For a browser smoke test, open the portal in a fresh tab, verify the access gate, enter the demo, and switch between Dashboard and Medical Records. Try the chart ranges, record search, a sample PDF, filter reset and both workflow previews. Repeat navigation at mobile width and switch the portal between light and dark. Log out and confirm a direct visit to Medical Records displays the access gate.

The portal passed Chromium smoke checks at desktop and mobile widths, including access gating, offline and error recovery, sidebar navigation, theme persistence, record filtering, pagination, PDF preview, upload file validation, and the sharing preview. The app passed ESLint using the Expo SDK configuration, TypeScript, Node tests, and production web export. Server-rendering checks covered both portal routes and the existing public routes.

## Verification baseline

The workspace migration was checked with Node.js 24.18.0 and pnpm 11.13.0.

| Check | Observed result |
| --- | --- |
| Frozen install | Both workspace packages resolved from the shared lockfile using the local pnpm cache. |
| Web start | The root `pnpm web` command served `/` and `/explore` with HTTP 200. |
| Web export | The client and server bundles built from `apps/mobile`. |
| Native configuration | Expo loaded the Android and iOS prebuild config. Device and emulator runs are pending. |
| TypeScript | The homepage update resolved the web tab ref mismatch. The TypeScript check passes. |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| pnpm or Node is missing | Open a shell with your Node version manager loaded. Run both version commands from that shell. |
| Frozen install fails | Compare the installed pnpm version with the prerequisite, then inspect the lockfile and manifest. Update the lockfile deliberately when changing dependencies. |
| Metro serves stale output | Stop the server and rerun `pnpm --filter @medishield/mobile exec expo start --web --clear`. |
| Emulator fails to open | Start the emulator or simulator first. Confirm Android exposes the target with `adb devices` or iOS lists it with `xcrun simctl list devices booted`. |

## Planned integration setup

The service and infrastructure directories contain placeholders. As implementations land, follow the [architecture guide](folder-structure.md#production-target). Provision an isolated prototype database, apply versioned migrations, seed fictional patients and encounters, start the API and required workers, then connect the clients and telemetry simulator. Document required environment-variable names with an empty-value template and store credentials server-side.

Verify registration, duplicate-scan blocking, alert acknowledgment, and expired referral handling with the [prototype acceptance criteria](todo.md#prototype-synthetic-workflows). Record the versions and commands used in the corresponding change.
