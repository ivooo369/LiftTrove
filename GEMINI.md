# Project Rules: Angular + Ionic + Capacitor

## Context & Token Efficiency

- NEVER scan, search, or read `node_modules/`, `.angular/`, `www/`, `dist/`, `android/build/`, or `android/.gradle/`.
- Read referenced files completely before editing.
- Before writing code for multi-file changes, list your assumptions and ask if anything is ambiguous instead of guessing.

## Tech Stack Conventions

- Use modern Angular standalone components, TypeScript strict typing, and Signals/RxJS cleanly without memory leaks.
- Use Ionic UI components (`ion-*`) and Capacitor v6+ official plugins; check `capacitor.config.ts` and `android/app/src/main/AndroidManifest.xml` before adding native permissions.
- Keep edits minimal and targeted-do not rewrite unrelated files or reformat untouched code.
  This was the first game i payed for and will probably be the last one.
