# Setup on Windows (VS Code + PowerShell), step by step

For someone new to VS Code. Follow it in order. Nothing here touches your old v0.2 folder.

## 0. Keep v0.2 safe

Do **not** extract the new zip on top of the old folder. The v0.3 zip unpacks into its own folder named `indohr-qc-workspace-v0.3`, so it cannot overwrite v0.2.

1. In File Explorer, find your old project (for example `D:\qc-workspace`).
2. Right-click it, **Rename**, and call it `qc-workspace-v0.2-OLD`. That is your backup. (Your review progress is stored in the browser, not in this folder.)

## 1. Extract v0.3

1. Put `indohr-qc-workspace-v0.3.zip` somewhere easy, for example `D:\`.
2. Right-click the zip, WinRAR, **Extract to indohr-qc-workspace-v0.3\\** (not "Extract here").
3. You now have `D:\indohr-qc-workspace-v0.3\`.

## 2. Install Node.js (once)

1. Open VS Code, then **Terminal, New Terminal**. A panel opens at the bottom. It is **PowerShell**.
2. Type `node -v` and press Enter. If it prints something like `v22.x.x`, skip to step 3.
3. Otherwise install the **LTS** version from https://nodejs.org (default options), then **close VS Code completely and open it again**.

## 3. Open the project

1. VS Code: **File, Open Folder...**, choose `D:\indohr-qc-workspace-v0.3`, then **Select Folder**.
2. If asked "Do you trust the authors?", choose **Yes, I trust the authors**.
3. Open a terminal again (**Terminal, New Terminal**). The prompt should end with `...\indohr-qc-workspace-v0.3>`. The terminal already starts in the right folder.

> What was "cmd in the address bar"? A shortcut for opening a terminal in a folder: click the Explorer address bar, type `powershell`, press Enter. You do not need it here because VS Code's terminal already opens in your project.

## 4. Install and check (use `npm.cmd`)

In Windows PowerShell, plain `npm` is sometimes blocked ("running scripts is disabled on this system"). `npm.cmd` avoids that. Type these one at a time:

```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
```

- `install` downloads the libraries (1 to 3 minutes). Warnings are normal; it should end with `found 0 vulnerabilities`.
- `test` should end with `Test Files ... passed` and **no failed tests**. It does **not** call any paid API.
- `build` should end with `built in ...` and no red errors.

## 5. Add your API key (needed only for AI analysis)

The app works without a key (you can review manually), but AI suggestions need one.

1. Get an API key from the Anthropic Console (console.anthropic.com). **API usage is billed separately from a Claude chat subscription.** Add a small prepaid credit and set a monthly spend limit.
2. In the terminal: `Copy-Item .env.example .env.local`
3. In VS Code open `.env.local` and paste the key after `ANTHROPIC_API_KEY=` (no quotes, no spaces). Save with Ctrl+S.
4. Never share `.env.local` or commit it. It is already in `.gitignore`.

## 6. Run the app

```powershell
npm.cmd run dev
```

Open the link it prints (usually http://localhost:5173). Leave the terminal running; stop it later with Ctrl+C.

If you edit `.env.local` while it runs, stop (Ctrl+C) and run `npm.cmd run dev` again.

## 7. Try it with the small sample ZIP

A synthetic test ZIP is in `fixtures\sample-evidence.zip` (coloured patterns, no real evidence). It is for testing the **workflow**. The AI will correctly say these are patterns, not towers.

1. Drag `fixtures\sample-evidence.zip` onto the upload box.
2. **Overview**: if the AI panel says it is unavailable, read why (usually the key is missing). If it is configured, press **Test connection** (costs a fraction of a cent).
3. **Photo review**: pick a slot, click an image in "All images". It only previews. Press **Confirm this image** to confirm.
4. **ATP fields**: fill in the fields.
5. **Finalize**: **Choose template .docx**, pick `templates\SA_ATP_TEMPLATE_SITE_ID_SITE_NAME_PER_15_OKTOBER_2026.docx`, tick the box, generate. Open the downloaded file in Word.
6. To test the AI on real pictures, make a separate ZIP with 5 to 10 of your own photos (not the whole NDPD export) and use that first.

## 8. Daily use

1. Download the evidence ZIP from NDPD by hand.
2. Upload it. Press **Analyse** (it shows the cost estimate and what will be sent).
3. Review slot by slot. AI only suggests; you confirm.
4. Fill the fields. **Finalize** shows what is missing. Generate the .docx and check it in Word.

## Troubleshooting

| Symptom | What to do |
|---|---|
| `npm` is not recognized | Install Node.js LTS, restart VS Code. |
| "running scripts is disabled" | Use `npm.cmd` instead of `npm`. |
| "Port 5173 is already in use" | Another copy is running. Close other terminals, or use the address it prints. |
| AI panel says unavailable | The message tells you why. Usually `.env.local` is missing or the key is empty. Restart `npm.cmd run dev` after editing it. |
| "AI provider rejected the API key" | The key is wrong, revoked, or has no credit. The run stops immediately. |
| Template "does not match" | Choose the original Nokia template. If Nokia changed the template, the mapping must be updated (see `docs/ATP_TEMPLATE_MAPPING.md`). |
| Word says the file is damaged | Tell me the exact message. This version was checked with an XSD validator, python-docx and LibreOffice, but not with Microsoft Word itself. |
| You want a fresh start | Use **Start over** in the app. Do not delete browser storage. |
