# Case study: a delivery hub for parallel AMR rollouts

*Fictional data, real problems. Built from scratch as a portfolio piece.*

## Context
A team rolling out autonomous mobile robots runs several customer sites at the same time. Each site goes through the
same nine phases, from site survey to hypercare, and each one needs engineers on site at the right moments.
In field operations I saw the same pattern again and again: the delivery work was fine, but the admin around it ate
the week. This project rebuilds, in a fictional setting, the kind of tooling I build for that.

## The problems
| Problem | What it costs |
|---|---|
| Every new project starts with an hour of copying folders, templates and schedules | Inconsistent setups; things get missed on the projects that start in a rush |
| Health is whatever the PM wrote on the last slide | Slippage shows up late, and RED means something different per PM |
| Getting an engineer on a client site takes 5–6 emails (registration, coordinator, budget, briefing) | Hours of chasing; engineers arrive without the access or the details they need |
| Plans live in personal spreadsheets | No single view for management; status meetings become data collection |

## What I built
One Google Sheet as the source of truth, with Apps Script around it. Five parts:

1. **One-click project setup.** A 7-field dialog creates the project ID, a 9-phase baseline schedule in working
   days, a standard Drive folder structure, a pre-filled Project Charter and SAT checklist, and notifies the PM.
2. **Rule-based portfolio health.** RED / AMBER / GREEN is calculated from days late and open risk scores,
   with thresholds in a Config tab. A generated Gantt shows slippage in red up to today.
3. **Risk & issue log.** Probability × impact scoring that updates as you type.
4. **On-site support requests.** A PM fills in a Google Form. The request is logged with a trip budget
   (per diem, hotel, mileage from Google Maps distance). Customer Success gets an email with exactly the details a client's
   security desk needs (name, phone, vehicle plate, electrical qualification). The on-site coordinator gets a Slack ping. When
   CS marks the request *Registered*, the engineer automatically gets a briefing email and a calendar event.
5. **Live web dashboard.** The same data as a web page for people who never open the sheet, refreshed every minute.

![Architecture](docs/architecture.svg)

## Design decisions and trade-offs

**Sheets + Apps Script instead of a PM tool.** Field teams already live in Google Workspace. There is nothing to buy or
roll out, and you can change the process in a day. The trade-off is scale and permissions. That's acceptable while the
process is still being shaped, and the logic (phase model, health rules, request flow) moves to Jira, Smartsheet or a
proper backend unchanged once it has settled down.

**Columns are found by header name, never by letter.** PMs will add and move columns. The code survives that.

**Every message goes through one gateway.** Email and Slack are sent from one place, which gives three things for free: a demo
mode that sends everything to one inbox with a banner naming the real recipient, an audit log of every
message, and one place to change channels later (for example, Teams instead of Slack).

**Health is computed, not typed.** A PM can't mark a project GREEN that is 12 working days late. Moving the threshold
is a Config change, so the rule is visible and agreed instead of personal.

**Working days with real Polish holidays.** Including Easter-based ones, calculated per year. A schedule that ignores
Corpus Christi is wrong in June.

**Built for Apps Script's limits.** Reads and writes are done in bulk. Project IDs are allocated under a document lock, so two PMs
creating projects at the same moment don't collide. Drive setup is slow, so it runs as a separate, resumable step that
stops itself after 4.5 minutes (safely under the 6-minute execution limit) and re-schedules the rest a minute later.

**Graceful fallbacks.** If Google Maps can't route a trip, the budget falls back to straight-line distance × 1.25 instead of
failing the whole request.

## Results (demo)
- New project: about 1 hour of setup down to under a minute, the same structure every time.
- Support request: 5–6 manual emails down to one form plus one status change.
- Portfolio status: always current, with no status collection before the weekly meeting.

*These are design targets for the fictional setup, based on the manual process they replace, not measured figures.*

## What I'd do next
- **Automatic risk escalation:** a daily trigger that emails owners and PMs about critical or overdue risks.
- **Daily site report:** a 2-minute form for engineers that rolls up into a PM digest and a PDF acceptance report.
- **For real production use:** a shared service account, sheet protection on computed columns, error alerts to a channel, and
  a review of the phase model and thresholds with the PMs before rollout. The code is the quick part. Getting everyone to agree on the rules takes longer.

## Screenshots
| | |
|---|---|
| ![Dashboard](docs/img/01-dashboard.png) | ![Timeline](docs/img/02-timeline.png) |
| ![Risk log](docs/img/03-risks.png) | ![Support requests](docs/img/06-support-requests.png) |
| ![Support form](docs/img/05-support-form.png) | ![Notifications](docs/img/08-email-notifications.png) |
