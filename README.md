# PageTogether

![PageTogether: for the parent who can't read the homework page](docs/poster.png)

**For the parent who can't read the homework page: one photo, and it is explained in their own language, so they can sit with their child again.**

Live app: **https://pagetogether-71998.web.app** · Works on any phone or laptop browser, in 34 languages · Native Android app in [`android/`](android), with explanations in 7 languages so far

**Watch the demo (under 3 minutes, a real Class 4 notebook page on the web and in the Android app): [youtu.be/g9-8esOd6gQ](https://youtu.be/g9-8esOd6gQ)** · [Devpost project page](https://devpost.com/software/pagetogether)

## Why I built this

A few weeks ago I was visiting a relative's home in the evening. Their son walked past and said, "Homework done." His parents smiled, then called me over, showed me his notebook and asked, "Can you check if this is right?" The homework was in English, and they don't read English. I found one answer only half done and one not done at all.

A little while after, their other child came to them with a notebook and asked for help. They looked at the page for a long time, turned it around, and finally said, "Ask your teacher tomorrow." The child went back to the room alone.

They were not careless parents. They wanted to help. They simply could not read what their own children were learning.

In India, 29% of rural mothers of school-age children never went to school (ASER 2024). Even parents who studied find new methods hard: in a 2024 US survey of parents of K-8 students, 59% said they struggle to help with homework (Prodigy Education).

That evening stayed with me. Millions of parents sit in the same chair every night: they love their children, they want to help, and the notebook in front of them is in a language or a method they never learned.

So I built **PageTogether**. A parent takes a photo of the notebook, and the app tells them in their own language what was taught today, what is right, what is wrong, and what to ask their child. Now "homework done" is something they can check, and "ask your teacher tomorrow" can become "come, let's do it together."

## What it does

- **Reads the page:** every question, the child's answer exactly as written, the teacher's note in red ink, and the homework due date.
- **Checks the answers:** arithmetic is checked by exact code (fractions, decimals, remainders, Indian digit scripts, lakh commas). Answers that are not plain sums (word problems, spellings, opposites, matras) are judged in the cloud only when the parent taps "Check the other answers". When the page itself is incomplete (a blank answer that may be on the next page, a question that starts on the previous page), the judge says it cannot tell and leaves the answer for the parent instead of marking it wrong. The parent can fix any misread question or answer and the check runs again.
- **Explains the lesson** in the parent's language (34 languages on the web, 7 so far in the Android app): what was learned today, how school teaches it now, the same idea with things at home (rotis, mangoes, laddoos, rupee notes), and what the teacher's note means. Every card can be read aloud where the device has a voice for that language.
- **Shows the maths with real things:** "3/4 of 12" becomes 12 rotis shared on 4 plates, 3 plates taken.
- **Ask my child:** three easy questions with their answers, so a parent who reads little can still check understanding.
- **Write to the teacher (web app):** the parent writes in their own language; a short, polite English note is ready to copy or send on WhatsApp.
- **This week (web app):** topics the child is doing well in and topics that need practice.

## Hybrid AI: what runs where, and why

| Step | Where | Why |
|---|---|---|
| Reading the photo | **On the device** (Gemini Nano through Firebase AI Logic, `ONLY_ON_DEVICE`) | A child's notebook is private. When the device can read it, the photo never leaves the device. |
| Checking the on-device read (web) | **Code** on the device | Handwriting is hard for a small model. If the read comes back in scraps of working or in a script the device model reads poorly, the app does not show it and offers the cloud instead. Every on-device result says that handwriting is sometimes read wrongly, with a one-tap "Read it in the cloud instead". |
| Reading the photo when the device cannot | **Cloud** (`ONLY_IN_CLOUD`), only after the parent agrees | The app asks first (on the web, in the parent's language). The photo is sent only to read this page, and the app does not keep a copy. Saying no sends nothing. |
| Right or wrong for arithmetic | **Code** on the device | Exact and repeatable. No model guesses a mark. |
| Judging open answers, explaining | **Cloud** (Gemini through Firebase AI Logic), text only | Explanations (34 languages on the web, 7 in the Android app) need the larger model. Only the words of the page are sent, never the photo. |
| Note to the teacher (web) | **Cloud** when online; **on the device** (`ONLY_ON_DEVICE`) when offline, if Gemini Nano is set up in Chrome, for words typed in Roman letters | Online, the larger model gives the best wording. With no network, Gemini Nano still writes the note on the device, and the app says so. |

Every result shows where it came from, using the SDK's real `inferenceSource`: "Page read on this device" or "Page read in the cloud". On the web, a privacy card counts the text sent for each step: "Photo: stayed on this device · Sent to the cloud: 312 letters of text".

Why not `PREFER_ON_DEVICE` for the photo: when the device model is missing, it falls back to the cloud silently. That would upload a child's notebook without asking, so the app checks the device first and asks before any upload.

**Built to keep working:** if a cloud model is busy, has used its quota, or returns unusable output, the app moves to the next model in a list that can be changed live through Remote Config, and a slow model gets a parallel backup request to the next one; offline, it says so clearly and keeps the page and the arithmetic results.

## Firebase products used

- **Firebase AI Logic** — hybrid on-device and cloud inference (Gemini Nano and Gemini models)
- **App Check** with reCAPTCHA Enterprise — enforced for AI Logic and Cloud Firestore
- **Authentication** — anonymous sign-in, no account needed
- **Cloud Firestore** — weekly progress (web app): subject, topic names, counts and date only, protected by rules that allow each parent only their own data and only those fields
- **Remote Config** — the cloud model list, changeable without a new release
- **Hosting** — the web app

## Languages

**India (24):** English, Hindi, Bhojpuri, Bengali, Tamil, Assamese, Bodo, Dogri, Gujarati, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Telugu, Urdu.

**Where most adults cannot read (10):** languages widely spoken in the countries with the lowest adult literacy in UNESCO data: French (Chad, Niger, Mali, Guinea, Burkina Faso, Benin), Arabic (Chad, Sudan, Somalia, Mauritania), Portuguese (Mozambique, Guinea-Bissau), Pashto and Dari (Afghanistan), Amharic (Ethiopia), Somali, Hausa (Niger, Nigeria) and Haitian Creole, plus Spanish for immigrant parents with limited English. Examples in the explanation come from a home where the language is spoken.

Urdu, Kashmiri, Sindhi, Arabic, Pashto and Dari switch the whole app to right-to-left.

## Try it (about 2 minutes)

1. Open **https://pagetogether-71998.web.app** on a phone or laptop (free, no sign-up) and choose a language.
2. Tap **Try a sample page → Maths: fractions**.
3. If your browser cannot read pages on the device, the app asks before using the cloud. Tap **Yes, read it in the cloud**.
4. See the marks: two answers need attention, with the right answers. Tap **Fix what we read** on one and change the answer.
5. Tap **Explain this to me**: the roti story and the lesson in your language. Switch languages with the chips at the top.
6. Tap **Ask my child**, then **Write to the teacher**.
7. **With your own homework page:** tap **Take a photo of today's page** (or **Choose a photo**), say yes when asked, then tap **Check the other answers** for word problems and other answers that are not plain sums.

**To see on-device reading:** use Chrome on a desktop (version 139 or later), open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled** and restart Chrome. In the app, open **Settings → Set up reading on this device** for the one-time model download. Pages are then read on your device and the badge says "Page read on this device". The first read can take up to two minutes. Chrome's built-in AI has its own hardware and free-disk requirements (see Built-in AI on developer.chrome.com); if your computer doesn't meet them, the app says so and offers the cloud.

## Android app

The same parent journey as a native Android app, in [`android/`](android) (Kotlin, Jetpack Compose, Firebase AI Logic Android SDK with `firebase-ai-ondevice`).

- **Reading the photo:** when Gemini Nano is ready on the phone (`FirebaseAIOnDevice.checkStatus()` is `AVAILABLE`), the page is read with `InferenceMode.ONLY_ON_DEVICE` and the photo never leaves the phone. On other phones the app asks first, and only after **Yes, read it in the cloud** uses `ONLY_IN_CLOUD`. If an on-device read fails, the app offers **Read it in the cloud instead**, which asks the same question first.
- **Marks:** the arithmetic checker is the same code as the web app, ported to Kotlin and tested with 24 JVM unit tests using cases taken from the web suite (`android/app/src/test`).
- **Check the other answers, Explain this to me, Ask my child:** text only, in the cloud, in English, Hindi, Bengali, Tamil, Telugu, Marathi and Urdu, read aloud with Android text-to-speech where the phone has a voice for that language.
- **The real source on screen:** "Page read on this device" or "Page read in the cloud", from the SDK's `inferenceSource`.

**Build it:** Android SDK 37, JDK 17 or later. Register an Android app with package `app.pagetogether` in your Firebase project, put its `google-services.json` in `android/app/`, register an App Check debug token and add it to `android/local.properties` as `appcheck.debug.secret=<token>`, then run `./gradlew :app:testDebugUnitTest :app:assembleRelease` in `android/`, and install `app/build/outputs/apk/release/app-release.apk` on an Android 8.0+ phone. Tap **Try a sample page → Maths: fractions**. The app is installed outside Google Play, so it uses the App Check debug provider.

## How it was tested

- **318 unit and property tests (Vitest + fast-check):** the arithmetic checker against an exact fraction oracle on thousands of generated sums in six digit scripts; the page parser and AI output parsers on random input; privacy properties (the photo is never routed to the cloud without consent in any device state; cloud prompts never contain image data; nothing is sent while offline).
- **50 end-to-end tests (Playwright)** on a laptop screen, 48 of them also on a phone screen: read → fix → explain → ask → teacher note; open answers judged only on request; saying no to the cloud sends no request; offline behaviour; right-to-left Urdu; settings and delete-all; races between a parent's correction and a late cloud answer; keyboard-only use. The same flow is also run on the live site with real App Check before a release.
- **Accessibility:** the main screens pass axe WCAG 2.1 AA checks with no serious or critical issues. Lighthouse: Accessibility 100, Best Practices 100, SEO 100.
- **On-device:** the full flow was run in Chrome with Gemini Nano: the sample page was read on the device with every answer marked correctly.
- **Real notebook pages:** eight photos of a child's real notebook (Class 4 maths with units, Hindi question-and-answer pages, a school diary, a nearly blank page), each read on the device and in the cloud through the live app. The results shaped the on-device read check and the judge's "cannot tell" rule above. In the cloud, the division and multiplication answers with kilometres, metres and centimetres were judged correctly, and the nearly blank page gave a clear "No questions found" message.
- **More photos:** 12 homework photos from the internet; pages that cannot be read are refused instead of guessed. Eight damaged versions of one sample page (tilted, sideways, upside down, blurred, dark, shadowed, tiny, angled) were each read in the cloud with all 5 answers right.

## Run it yourself

Firebase setup (once, in the Firebase console): create a project and a web app; turn on **AI Logic** with the Gemini Developer API; turn on **Anonymous** sign-in; create **Firestore** and run `firebase deploy --only firestore:rules`; register the web app with **App Check** using a reCAPTCHA Enterprise key; optionally load `remoteconfig.template.json` into Remote Config.

```bash
npm install
cp .env.example .env.local      # add your Firebase web app settings and the reCAPTCHA key
npm run dev                      # http://localhost:3000
npx vitest run                   # unit and property tests
npx playwright install chromium   # once
npx playwright test              # end-to-end tests
```

For local development, register an App Check debug token in the Firebase console and put it in `.env.development.local` as `NEXT_PUBLIC_APPCHECK_DEBUG_TOKEN`.

## Licence

Apache License 2.0. See [LICENSE](LICENSE).

---

Made by **Wageesha Tripathi** · [LinkedIn](https://www.linkedin.com/in/wst2002/) · [Email](mailto:tripathiwageesha2002@gmail.com) · [GitHub](https://github.com/WST2002) · [YouTube](https://www.youtube.com/@wst2002rk)
