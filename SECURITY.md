# Security policy

Watchless runs only on your own Mac and listens on `127.0.0.1`. It is not meant to be exposed to a network or hosted as a public service.

## Supported versions

Only the latest commit on `main` gets security fixes.

## Reporting a vulnerability

Please do not open a public issue. Report it privately through [Report a vulnerability](https://github.com/YungBenn/watchless/security/advisories/new) on the repository's Security tab. Include the steps to reproduce it and what an attacker could do.

You should get a reply within a week. Once a fix is on `main`, the advisory is published with credit to you, unless you prefer to stay anonymous.

## Keeping your setup safe

- Keep your Anthropic credentials in your shell, `ant auth login` or the gitignored `.env`. Never commit them.
- Do not bind Watchless to `0.0.0.0` or forward its port: anyone who can reach it can start Jobs on your Anthropic account.
