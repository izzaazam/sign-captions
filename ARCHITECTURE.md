# Sign to Action — architecture and implementation notes

## Repository baseline

This repository is a static, single-page HTML application. The existing `index.html` contains the responsive interface, styles, data, and application logic; there is no package manifest, server, or application backend. The app uses browser APIs and imports MediaPipe Tasks Vision 0.10.14 from jsDelivr when the user explicitly starts the camera.

## Existing functionality to preserve

- Four in-page tabs: Live Translate, Learn PSL, Text & Voice, and Our Mission.
- Camera permission is requested on demand; MediaPipe Hand Landmarker runs in the browser and the camera stream is stopped on page hide or when the camera control is used.
- Experimental single-frame hand-pose heuristics and browser-local user samples are separate from dictionary entries. These are not a validated PSL recognition model. Saved user samples are not uploaded.
- English/Urdu captions, confidence display, temporal repeat suppression, transcript, export/copy, opt-in local transcript saving, and curated response suggestions.
- Searchable starter vocabulary, local favourites and lesson progress, browser speech synthesis, optional browser speech recognition, and quick bilingual communication cards.
- Interface direction can be switched to RTL for Urdu. PSL.org.pk is linked as the external learning resource; third-party demonstrations are not copied into the app.

## Important product and safety boundaries

The hand-pose rules and single-pose user samples must not be described as a trained or verified PSL recognizer. Dictionary entries are learning prompts and do not become camera-recognizable signs merely by being listed. A hand-only, one-hand detector cannot reliably represent dynamic, two-handed, facial, or body grammar. Keep unknown matches unknown, retain the prototype disclaimer, and treat any recognition output as unverified.

Speech recognition and synthesis are browser-dependent. Browser speech-recognition implementations can process audio using browser/vendor services; do not describe that feature as guaranteed on-device. No audio or camera recordings should be persisted by this application. Transcript saving is an explicit opt-in local-storage action.

## Data and recognition extension guidance

Keep learning content independent from recognition labels. Before adding a recognition class, require a real model or reviewed examples, provenance and license information, signer/region metadata where known, an evaluation procedure, and validation with Deaf PSL users and qualified PSL educators. Keep unverified entries visibly separate. Do not copy official dictionary videos without permission.

The dataset pointers and current public documentation review are recorded in [DATASETS.md](DATASETS.md). Public availability alone is not proof of permission to redistribute, train, or use commercially; re-check the upstream license and data provenance before use.

## Manual smoke-test checklist

Run the static page over HTTPS or localhost in a current desktop and mobile browser. Confirm each item in the browser that supports the relevant API; camera/microphone hardware and permissions are required for those checks.

- Navigate among all four tabs; switch English/Urdu direction; check narrow and wide layouts.
- Start camera once, accept permission, confirm preview/landmarks, pause and resume recognition, then stop and confirm the camera indicator turns off. Deny permission and verify an actionable error.
- Try the existing heuristic vocabulary in good lighting, then show no hand/unknown poses. Check confidence display, repeat suppression, transcript, and that no dictionary-only word is presented as detected.
- Check transcript reset, copy/export, opt-in save rejection without consent, and local save with consent. Verify the summary only restates recognized words and does not invent context.
- Check that suggestions change for order, shopping, transport, help/health, and default contexts; select a reply to speak it. Confirm no reply is sent automatically and the interface says PSL demonstrations are unavailable unless an authorized verified asset is supplied.
- Search the dictionary in English and Urdu, filter categories, favourite/unfavourite entries, mark lesson practice complete, and refresh to confirm local progress.
- Test English and Urdu speech synthesis with actual available voices; confirm the Urdu fallback when no Urdu voice exists. Test speech recognition only where supported, microphone denial, editable output, and manual typing.
- Check quick cards, phrase favourites, and the mission disclaimer. Inspect console and network activity, noting the external MediaPipe runtime/model requests that occur only after camera activation.

This repository has no automated test runner or browser-test setup at present; the checklist is a manual verification plan, not a claim that hardware/browser tests have been executed.
