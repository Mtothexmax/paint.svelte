# Privacy Policy — Paint (paint.svelte)

_Effective date: 5 December 2026_

This policy covers Paint, the image editor published at
<https://github.com/Mtothexmax/paint.svelte>: the web app (GitHub Pages) and the
desktop and Android apps built from the same code.

## Short version

- Your images are processed **only on your own device**. They are never uploaded.
- There are **no accounts, no analytics, no ads, no tracking and no cookies**.
- The app only goes online to **download AI models** when you use an AI
  feature, and (for the web app) to load the app itself.

## What stays on your device

Everything you open, paint, edit, filter or export is processed locally in your
browser or in the app's built-in browser engine (CPU and graphics card). Saving
or exporting writes files only where you choose.

To make the app convenient, it stores the following **locally on your device**
(browser storage / the app's own storage folder). None of it is sent anywhere:

| What | Why | How to remove it |
|---|---|---|
| Your open images and their layers (session) | Restores your work after a reload or restart | Close the images, or clear the site's / app's data |
| Settings (last used tool and filter values, layout) | Remembers your preferences | Clear the site's / app's data |
| Downloaded AI models | So they are only downloaded once | Clear the site's / app's data |

## Clipboard

The app reads the clipboard **only when you paste** (Ctrl+V, "New From
Clipboard", "From Clipboard…") and writes to it only when you copy. Your
browser or operating system may ask for permission first.

## Network connections

**AI models.** When you use an AI feature (for example background removal,
AI document shadow removal or AI upscaling), the app downloads the required
model file once from **Hugging Face** (`huggingface.co`, operated by Hugging
Face, Inc.). Like any download, this request transmits technical data such as
your IP address and browser/app version to Hugging Face. No image data is
sent — the model runs on your device. See Hugging Face's privacy policy:
<https://huggingface.co/privacy>.

**Web app hosting.** The web version is hosted on **GitHub Pages** (GitHub,
Inc.). When you load it, GitHub receives technical data such as your IP
address, as described in the GitHub General Privacy Statement:
<https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>.

**App downloads.** The desktop and Android installers are downloaded from
GitHub Releases; the same GitHub privacy statement applies to that download.
The installed apps do not check for updates and make no other connections.

## Android permissions

The Android app requests only **Internet access**, which is used solely for the
AI model downloads described above.

## Children

The app does not collect personal data from anyone, including children.

## Your rights

Because the developer does not receive or store any personal data from the app,
there is nothing held about you that could be accessed, corrected or deleted.
For data processed by GitHub or Hugging Face, please refer to their privacy
policies linked above. Under the GDPR you also have the right to lodge a
complaint with a data protection supervisory authority.

## Changes

If the app's handling of data changes, this policy will be updated and the
effective date above changed. The current version is always at
<https://github.com/Mtothexmax/paint.svelte/blob/main/PRIVACY.md>.

## Contact

Questions about this policy: please open an issue at
<https://github.com/Mtothexmax/paint.svelte/issues>.
