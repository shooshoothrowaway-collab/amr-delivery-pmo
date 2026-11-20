# AMR Delivery PMO: workflow automation for warehouse-robotics rollouts

A Google Sheets + Apps Script **project delivery hub** for teams that roll out
autonomous mobile robots (AMRs) across many customer sites at once.

> All companies, people, sites and data are **fictional**. This is a portfolio piece built from scratch.
> It reproduces the *kind* of tooling I build in field operations, not any employer's actual system.

## The problem
Delivery teams running 5–10 parallel AMR projects lose hours every week to admin. They set up folders and documents
for each new project by hand, keep schedules in personal spreadsheets, find risks too late, and chase people
for site-support logistics. Project health depends on whoever updated the slide last.

## What it does

| Module | What a PM experiences | Status |
|---|---|---|
| **One-click project setup** | Fill in 7 fields, and you get a Drive folder structure, Project Charter, SAT checklist, a 9-phase baseline schedule in working days (Polish holidays excluded), a register entry and a notification | ✅ Stage 1 |
| **Portfolio dashboard** | Rule-based RED/AMBER/GREEN health per site, KPI tiles, top risks, milestones due | ✅ Stage 1 |
| **Timeline** | Auto-generated weekly Gantt with slippage shown in red up to today | ✅ Stage 1 |
| **Risk & issue log** | Probability × impact scoring; automatic escalation for critical or overdue items | 🟡 scoring done, escalation in Stage 3 |
| **On-site support requests** | Google Form → CS team gets the delegate's details for client site registration → Slack ping to the on-site coordinator → visit planned with per-diem budget | ✅ Stage 2 |
| **Daily site report** | Engineer submits a 2-minute form → PM gets a daily summary → PDF installation/acceptance report | ⏳ Stage 4 |

## Architecture
![Architecture: triggers → Apps Script modules → Google services, all around one Google Sheet](docs/architecture.svg)

## Screenshots
| Portfolio dashboard | Risk & issue log |
|---|---|
| ![Dashboard](docs/img/01-dashboard.png) | ![Risk log](docs/img/03-risks.png) |
| **Timeline (slippage in red)** | **Support requests with trip budget** |
| ![Timeline](docs/img/02-timeline.png) | ![Support requests](docs/img/06-support-requests.png) |

The full story, with the design trade-offs, is in [CASE_STUDY.md](CASE_STUDY.md).

## Design principles
- **Columns are addressed by header name**, so PMs can reorder or add columns without breaking automations.
- **Every notification goes through one gateway** (`Notify.gs`). That gives demo mode, an audit log and a single place to change channels.
- **Health is computed, not typed**: thresholds live in `Config.gs` (`HEALTH_RULES`).
- **Working-day scheduling** with Polish public holidays, including movable feasts calculated from Easter.
- **Concurrency-safe**: project IDs are allocated under a document lock.

## Tech
Google Apps Script (V8), Sheets, Drive, Docs, Gmail (MailApp), Slack incoming webhooks, HtmlService.

## Run it yourself
See [SETUP.md](SETUP.md). It takes about 10 minutes and needs a personal Google account.

## Structure
```
apps-script/   Config · Utils · Notify · Projects · Dashboard · Support · WebApp · DemoData · Setup · Menu · *.html
docs/          architecture diagram + screenshots
dist/          single-file bundle (Code.gs) for one-paste install
```
