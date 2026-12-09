# AU SmartBike — SP1

Current SP1 frontend and Flask student verification backend.

## Run locally

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
```

Put the generated value after `SECRET_KEY=` in `.env`, then run:

```sh
python app.py
```

Open http://127.0.0.1:8000. Use Flask rather than Live Server for login.

## Student verification

Student addresses must match `u` followed by digits and `@au.edu`.
Codes expire after 10 minutes, have a 60-second resend cooldown, and allow
five incorrect attempts. Successful verification opens Profile. Sessions
expire after eight hours; signing out invalidates the server session.

`MAIL_MODE=console` prints test codes in the Flask terminal and does not
prove ownership of a real mailbox. Microsoft Graph delivery is implemented
but requires AU-approved credentials and sender-mailbox permissions. Fill in
the Microsoft settings in `.env` and set `MAIL_MODE=microsoft` to enable it.
Real delivery has not yet been tested with AU credentials.

SQLite data is created automatically in `data/`. Never commit `.env`,
databases, virtual environments, OTPs or credentials.

## Current scope

Includes Login, Profile, Settings, History and Rules & Regulations.
The help page supports English, Thai and Myanmar, with light/dark themes.
Incident submission and official support contacts are not configured;
penalties are proposed. Home, Wallet, rental, scan and admin pages are not
part of this version. Some shared navigation links still point to those
future pages.

This repository replaces the older frontend with the current local SP1
snapshot. Earlier versions remain available in Git history.
