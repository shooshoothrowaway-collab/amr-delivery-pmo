# Setup (about 10 minutes)

Use a **personal** Google account (not a work account).

1. Go to [sheets.new](https://sheets.new) and name the spreadsheet **AMR Delivery PMO Hub**.
2. **Extensions → Apps Script.** Name the project **AMR Delivery PMO**.
3. **Project Settings (gear icon)** → tick **Show "appsscript.json" manifest file in editor**.
4. In the editor, create one file per file in `apps-script/` and paste in the contents:

   | Local file | Create in Apps Script as |
   |---|---|
   | `appsscript.json` | (already exists, replace its contents) |
   | `Config.gs`, `Utils.gs`, `Notify.gs`, `Projects.gs`, `Dashboard.gs`, `DemoData.gs`, `Setup.gs`, `Menu.gs`, `Support.gs`, `WebApp.gs` | **+ → Script**, use the same name without `.gs` |
   | `NewProject.html`, `WebAppPage.html` | **+ → HTML**, name them `NewProject` and `WebAppPage` |

   Delete the default `Code.gs`, or empty it.
5. Save (Ctrl+S). Pick `onOpen` in the function dropdown, click **Run**, and approve the permissions
   (Google shows "unverified app": **Advanced → Go to AMR Delivery PMO**).
6. Go back to the Sheet and reload it. A **PMO** menu appears.
7. **PMO → Set up / reset demo.** This takes about 1–2 minutes and builds every tab, the demo data and 5 project folders in Drive.
8. **PMO → Send test notification.** You should get a `[DEMO]` email. Check the **Log** tab.
9. **PMO → Submit demo support request.** This creates the support request Form and its triggers on first use
   (approve the extra permissions). **PMO → Support request form link** gives you the Form to share.
10. *Optional, live web dashboard:* in the editor, **Deploy → New deployment → Web app**, execute as *me*,
    access *anyone with the link*. **PMO → Open live web dashboard** then shows the URL.

## Optional: Slack
Create a Slack app with an *Incoming Webhook* in a test workspace, then paste the URL into
**Config → SLACK_WEBHOOK_URL**. Without it, Slack messages are only written to the Log tab, which is fine for a demo.

## Demo mode
`DEMO_MODE = TRUE` (the default) sends **every** email to you, with a yellow banner showing who it would
normally go to. The fictional people all have `@example.com` addresses.

## If something fails
- *"Sheet … not found"*: run **PMO → Set up / reset demo** first.
- *Permission errors*: run any function once from the editor and accept the scopes again.
- See **Executions** in the Apps Script editor for stack traces.
