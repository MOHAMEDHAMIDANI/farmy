# Farmy

Offline farm management for Android, in French and Arabic. All data lives on the phone (SQLite). When there is a connection it is copied to a Google Sheet in the farmer's own account.

## Develop

```sh
npm install
npm test            # farm logic, sync and translations
npm run typecheck
npx expo start      # press w for a browser preview, or scan the code with Expo Go
```

Google sync does not work in Expo Go or the browser. It needs the installed app.

## Build the APK

Needs a free account from https://expo.dev.

```sh
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

The first build offers to create a signing key: accept. When it finishes, open the link on the phone to install the app. Keep using the same Expo account: an app signed with another key cannot update the installed one.

## Set up Google sync (once)

1. Create a project at https://console.cloud.google.com.
2. In **APIs & Services > Library**, enable **Google Sheets API** and **Google Drive API**.
3. Configure the **OAuth consent screen** (Google Auth Platform): audience **External**, and add the scope `https://www.googleapis.com/auth/drive.file`. Then **publish** the app; while it is in "Testing", only listed test users can sign in.
4. Get the signing fingerprint: `npx eas-cli@latest credentials -p android`, profile `preview`, and copy the **SHA-1**.
5. In **Clients**, create an OAuth client of type **Android**, with package name `com.farmy.app` and that SHA-1.

Nothing has to be added to the code: Google recognises the app by its package name and signature. If the app is later sold through Google Play, add a second Android client with the SHA-1 that Play shows under app signing.

## How it is organised

- `src/domain/`: the rules. `Farm` is the only way to read or change data
- `src/db/schema.ts`: every table and column. After release, add a migration step instead of editing the first one
- `src/forms.ts`: every entry form, described as data
- `src/sync/`: `provider.ts` is the interface, `sheets.ts` the Google version. A backend would be another provider
- `src/app/`: screens; `src/ui/`: shared components and colours

**Numbers.** Stock is the sum of its movements. Using a product costs its average purchase price, and correcting an old entry recalculates everything after it. Cash is money that moved; profit counts costs when products are used or work is done.
