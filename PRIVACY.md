# CTS 6.2 privacy and permissions

The website stores jobs, profile information, contacts and settings in browser localStorage. The Chrome extension uses chrome.storage.local. Web and extension records are separate. They do not automatically synchronize. This project contains no analytics, remote scoring service or account system.

Job details, notes, resumes and offer values may be sensitive. Local browser data and exports are not encrypted by CTS. Use a trusted device and a dedicated website origin for real data. A shared GitHub Pages origin may also host other projects. Use fictional records on a public demo.

## Chrome access

- The sites listed under content_scripts in manifest.json allow matching job and application pages to be read for job fit, application detection and status updates. When allowed, CTS may record the employer, job description, application status and visited application-portal URL.
- activeTab and scripting allow user-triggered page extraction, scans and capture of the visible tab. A screenshot can contain unrelated visible information. OCR uses local Tesseract assets. A pending screenshot may be held in chrome.storage.session until processed or the browser session ends.
- storage and unlimitedStorage retain local profiles, jobs, contacts and job descriptions.
- alarms and notifications support scheduled reminders and backups. Turn them off in extension profile settings.
- downloads writes unencrypted JSON backups to Downloads/CTS6-preview-backups. Automatic backups are enabled by default in a fresh extension. Check settings after import.
- Opening a saved posting or portal visits that external website. Check imported links before opening them.

## Removal

Reset sample data clears the demo. Clear the website's site data to remove its records. The popup's Clear saved action keeps one recoverable job list locally for Undo clear. Use Forget cleared jobs to remove that list. Removing the extension clears its local browser records. Separately delete old exports and downloaded backups if needed. Browser storage cleanup cannot erase copies previously shared.
