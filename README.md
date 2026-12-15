# Calltime — Film Production Call Sheet

A lightweight, responsive call sheet editor for organizing shoot-day details, scene schedules, and cast call times. The editor saves automatically in the current browser; the clean, shareable call sheet can be previewed or printed.

**Live app:** [call-time-tawny.vercel.app](https://call-time-tawny.vercel.app/)

## Features

- Edit the shoot date, location, and general call time.
- Add, edit, and remove scenes and cast members with required-field validation.
- Sort scene and individual cast schedules by time.
- Preview a clean, print-ready call sheet.
- Share a read-only call sheet through a URL hash. Shared data is carried in the link and does not depend on the creator's local storage.
- Copy a plain-text schedule for messaging apps.
- Responsive layouts for desktop and mobile browsers.

## Technology

React, Vite, JavaScript, CSS, Lucide React, and browser `localStorage`. No backend or account is required.

## Run locally

Requirements: Node.js 18 or later and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To create a production build, run `npm run build`; to serve that build locally, use `npm run preview`.

Run the utility tests with `npm test`.

Call sheet data stays in the browser's local storage. A share link contains the call sheet data in its URL hash, so anyone with the link can view that information.
