<h1 align="center">🌸 Liko-AFC — Abundantia Florum ─Chromatica─</h1>
<div align="center">

![Version](https://img.shields.io/badge/version-0.7.3-purple.svg)
![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)
![BondageClub](https://img.shields.io/badge/BondageClub-Compatible-pink.svg)
![Languages](https://img.shields.io/badge/i18n-TW%20%7C%20CN%20%7C%20EN%20%7C%20DE%20%7C%20FR%20%7C%20RU%20%7C%20UA-blue.svg)

</div>

<p align="center"><a href="README.md">繁體中文</a> ｜ <b>English</b></p>

A Bondage Club UserScript that lifts the native lover limit with multiple lovers, relationship stages (dating → engaged → married), and a bundled **Heart Lock** padlock — no separate install required.

---

## ✨ Features

### 💕 Extended Lovers
- A separate extended-lover list, independent of the native system, capped at **20**.
- Propose from the dialogue menu; the other side has **3 minutes** to accept (60 s cooldown between proposals to the same person).
- Break up any time from the dialogue menu or `/afc-breakup`. In the settings page the Break-up button stays greyed out until you have **not met for more than 7 days**. The other party is notified; if they are offline or miss the notice, the records stay asymmetric until repaired through Restore.

### 💍 Relationship Stages
- Engagement can be proposed after 7 days of dating, marriage after 7 days engaged; the other party must accept online.
- Each stage has its own tag colour: dating (pink), engaged (gold), married (rose).

### 📋 Profile Panel
- Browse a character's extended lovers on their Profile page, 10 per page (up to 20), paged with a right-pointing triangle.
- Shows the stage plus the duration or start date (switchable in settings), with optional online indicators.
- Exposes `window.Liko.AFC` so other plugins can overlay buttons on entries; see [Public API](docs/Public-API.md).

### 🔄 Relationship Restore
If a restore request is declined, the side that still has the record can end the relationship, resend, or keep it. A second decline after resending deletes it. After keeping (or not answering), no more requests are sent automatically.
When only one side holds the record, either party can request a restore from the dialogue menu; once accepted, the original start date and stage are preserved.

### 🏠 Lover Room Sharing
When a lover enters a private room, its name is shared with online lovers via AccountBeep and exposed to other plugins through `getLoverRoom()`.

### 🔒 Heart Lock (bundled)
A heart-shaped padlock that extended lovers or native BC lovers can apply and remove, with five tabs: **Overview / Note / Timer / Control / Unlock**.

| Feature | Description |
|---|---|
| Note | Up to 500 characters, image URLs can be embedded |
| Timer | Unlocks automatically on expiry, optionally removing the restraint too |
| Vibe | Off / Low / Medium / High, with a vibration message every 60 seconds |
| Orgasm control | Normal / Edge / Deny |
| Anti-Escape | Restores and announces a lock that was removed abnormally; repeated conflicts in a short time pause auto-restore |
| Craft Lock | Preset Heart Lock settings on a crafted item in BC's crafting screen; the lock is applied when the item is used |
| Recovery | A lost lock is rebuilt from saved settings and a full snapshot, after the wearer confirms |

Data retention and protection rules are described in [docs/Storage.md](docs/Storage.md) (Chinese).

### 🌐 i18n
Traditional Chinese, Simplified Chinese, English, German, French, Russian and Ukrainian. Chat announcements are rewritten into each recipient's language ([details](docs/Localization-Engine.md), Chinese).

**Help improve the translations**: open the **[online dictionary editor](https://awdrrawd.github.io/BC-AFC/Translation/)**, edit the entries, press “Copy & open GitHub”, paste over the file and submit a pull request (a GitHub account is all you need). Adding a new language also needs a change to `src/i18n/i18n.js`, so please open an [issue](https://github.com/awdrrawd/BC-AFC/issues) first.

---

## 📦 Installation

| Method | Steps |
|---|---|
| **Liko PCM** (recommended) | Enable AFC in the [Liko PCM](https://awdrrawd.github.io/liko-Plugin-Repository/) plugin list |
| **FUSAM** (recommended) | Install [FUSAM](https://sidiousious.gitlab.io/bc-addon-loader/) → log in to BC → **ADD-ON** at the top of the settings page → find **Liko-AFC** → pick a branch → **Save** → reload |
| **Tampermonkey / Violentmonkey** | Install **[loader.user.js](https://awdrrawd.github.io/BC-AFC/loader.user.js)**; it fetches the latest CI build from GitHub Pages |
| **Browser console** | F12 → Console, paste the code below |
| **Bookmarklet** | Use the bookmarklet below |

```javascript
import(`https://awdrrawd.github.io/BC-AFC/assets/main.js?v=${Date.now()}`);
```

**Bookmarklet**: Create a bookmark and paste the whole line below into its URL field. Click it once BC is open (click again after a reload).

```javascript
javascript:(function(){import('https://awdrrawd.github.io/BC-AFC/assets/main.js?v='+Date.now());})();
```

Dependency: [bcModSdk](https://github.com/Jomshir98/bondage-club-mod-sdk). Bondage Club loads it itself since R128 (`Scripts/lib/bcmodsdk.min.js`); AFC uses that copy and does not load its own, whichever way you install.

---

## ⚙️ Settings

BC **Preferences → AFC Settings**:

| Setting | Description |
|---|---|
| Extended lover system | Enables or disables the whole system (lock permissions are all off when disabled) |
| Extended lover locks | Allows lovers to use the Heart Lock on you |
| Owner may use extended locks | Allows your owner to use the Heart Lock |
| Online indicator | Green dot on the Profile page |
| Display mode | Date / duration |
| Vibration messages | Off / broadcast / visible to yourself only |
| Vibration sound | Plays a sound when vibrating (only you hear it) |

## 💬 Chat Commands

| Command | Description |
|---|---|
| `/afc-propose [member number]` | Propose to a player in the same room |
| `/afc-status` | Show plugin status, lover list and number of lovers online |
| `/afc-breakup [member number]` | End a relationship |
| `/afc-lastseen` | Show when you last met each lover |
| `/afc-debug-hidden` | Diagnostics: print the field structure of the next Hidden message (debug mode only) |

**Debug mode**: run `localStorage.setItem('AFC_DEBUG', '1')` in the console and reload to get diagnostic logs and diagnostic commands; `localStorage.removeItem('AFC_DEBUG')` turns it off. Errors and warnings are always printed.

---

## 🛠️ Development

Sources are modules under `src/`, bundled by Vite; pushes to `main` are verified and deployed to Pages by GitHub Actions.

```bash
npm install
npm run dev        # build --watch + preview on :5175, use with loader.local.user.js
npm run build      # outputs dist/ (copies Images/ into public/ first)
npm run check      # lint + test + orphan module check (CI also runs check:i18n, build, check:assets)
npm run check:i18n # verifies the shared i18n engine copy was not hand-edited (offline SHA256)
npm run check:assets
npm run check:bc -- <BC source directory>   # checks that hooked BC functions still exist
npm run setup-hooks                         # optional: enable the pre-commit checks
```

CI uses Node.js 24. On Windows, `run_dev.bat` starts the dev server.

Local development: install `loader.local.user.js` (loads `http://localhost:5175/assets/main.js`), run `npm run dev` and reload BC.
Note: `dist/assets/main.js` (entry) and `app.js` (application) must be published together.

## 📚 Documentation

Architecture, data storage, public API, translation engine and compatibility notes are in **[docs/](docs/README.md)** (Chinese).

## 📄 License

MIT License © Likolisu. When using code from this project, include a link to the source or keep the copyright notice.

🐾 Made with 🐾 by **Likolisu**
