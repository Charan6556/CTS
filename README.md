# CTS · Career Tracking System

CTS helps you decide which jobs to apply for and keep track of what happens next. The **Chrome extension** shows a fit score on supported job postings. The **web dashboard** lets you compare roles, track interviews and plan follow-ups. Both run locally without an account or API key.

[Download ZIP](https://github.com/Charan6556/CTS/archive/refs/heads/main.zip) · [Privacy and permissions](PRIVACY.md) · [Release notes](CHANGELOG.md)

## Choose how to start

| I want to… | Start here |
| --- | --- |
| See a floating score while browsing jobs | [Install the Chrome extension](#install-the-chrome-extension) |
| Explore CTS with 34 fictional jobs | Extract the ZIP, open `index.html` in Chrome and choose **Try the live demo** |
| Track my own applications without installing anything | Open `index.html` and choose **Start with my jobs** |
| Check a job on an unsupported site | Paste its description into **Fit Lab** |

**The extension and website save data separately.** Set up your skills in the version you plan to use. Transfer records with a JSON backup. The demo has its own storage.

## Install the Chrome extension

1. [Download the ZIP](https://github.com/Charan6556/CTS/archive/refs/heads/main.zip) and extract it to a folder you can keep.
2. Enter `chrome://extensions` in Chrome’s address bar and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`, usually `CTS-main`.
4. Open Chrome’s Extensions menu, pin **CTS**, then click **CTS → Profile**.
5. Under **04 — Skills**, add at least one strong or basic skill. Wait for **Saved**.
6. Under **08 — Settings**, confirm **Show the fit badge on job pages** is checked. It is on by default.
7. Open an individual job posting on a supported site. Refresh any tabs that were open before installation.

### Read the floating badge

The badge appears in the **bottom-left corner**. A score of **87** means 87 out of 100 for the requirements CTS recognized. It does not predict your chances of getting an interview.

Click the badge to inspect matching skills, gaps, eligibility flags and confidence. Choose **Save as Planned** to add the job to your dashboard.

CTS includes site rules for LinkedIn, Workday, Greenhouse, Lever, Ashby and selected company career pages. See [manifest.json](manifest.json) for the full list of URL patterns. Page layouts vary, and a listed site may change how it presents a job.

### If the badge is missing

- Confirm you saved skills in the **extension profile**. The standalone web page cannot put a badge on other sites.
- Check that Chrome allows CTS to access the current site. Open the full posting and expand the description. CTS needs more than 300 characters of extracted job text.
- A list of submitted applications uses a separate status tracker. Open a single posting to see the score.
- If the badge shows **?**, CTS could not calculate a reliable numeric score. Try the full description in **Fit Lab** and review the requirements manually.

## Make the profile your own

A fresh workspace starts with no skills or applications. Browse 20 skill categories or type your own terms. For example, a data analyst could add SQL and Excel as **Strong**, then Tableau as **Basic**. Basic skills receive partial credit. To recognize alternative names, enter a line such as `Customer support = client support, customer assistance`.

Add project evidence, target roles and resume versions to improve comparisons. Changing a role theme only changes the appearance. It never assigns skills. Eligibility checks are based on wording CTS can identify, so verify important requirements in the original posting.

## Use the dashboard

| View | What you can do |
| --- | --- |
| Overview | Set a weekly goal, customize widgets and click a heatmap day to see applications |
| Pipeline | Filter and sort jobs, update several records or compare up to three roles |
| Board | Drag a job to a new stage and inspect the timeline in its details |
| Calendar and Interviews | Schedule rounds, record questions and see follow-ups |
| Insights | Explore recurring skill gaps and compare outcomes by resume |
| Offers | Compare first-year USD totals from salary, bonus, equity, signing bonus and relocation |
| Screenshot | Review text extracted locally from an image before saving records |

Press **Cmd+K** on macOS or **Ctrl+K** on Windows and Linux to jump to a job, page or action. **More → Undo last change** reverses the latest dashboard deletion or status change during the current session if the affected records are unchanged.

## Back up or move your data

Use **More → Download backup (.json)** before updating the extension, moving its folder or clearing browser data. In the destination workspace, choose **More → Restore from backup**. Restore adds missing jobs and preserves existing jobs with matching keys. CSV is for reporting only.

The website uses browser local storage. The extension uses Chrome extension storage and enables automatic backups by default in `Downloads/CTS6-preview-backups`. Backups can contain contact details, resume text and compensation. Keep them private and out of Git. See [PRIVACY.md](PRIVACY.md) for permissions and deletion instructions.

## Run locally and test

There is no build step. Opening `index.html` directly provides a simplified profile editor. For the full web profile and screenshot OCR, serve the repository locally.

```sh
git clone https://github.com/Charan6556/CTS.git
cd CTS
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [the local dashboard](http://127.0.0.1:8080/). To run the checks from the repository root, use Node.js 22 and Python 3.

```sh
node --test tests/*.test.cjs
python3 tests/check_assets.py
```

Tests cover matching, profile isolation, backup merging and simulated dashboard interactions. Live portal capture, OCR, notifications and browser layout need separate browser checks.

## Code guide

- [match.js](match.js) parses requirements and computes fit, eligibility and confidence.
- [capture.js](capture.js) and [applist.js](applist.js) handle the floating badge and portal status updates.
- [dashboard.js](dashboard.js) coordinates the dashboard. [store.js](store.js) handles migrations and backups.
- [web.js](web.js) provides browser storage and isolated demo records.
- [vendor/](vendor/) contains the Tesseract OCR engine, worker and English language data used for local screenshot processing.
