# BILLNOTE SMS OTP setup (MSG91)

Email OTP has been removed. Login supports **password** + **SMS OTP**. Signup always verifies **mobile via SMS**.

## 1) MSG91 account

1. Sign up: https://msg91.com  
2. Complete KYC if asked  
3. Dashboard → **Authkey** copy → this is `MSG91_AUTH_KEY`

## 2) India DLT (required for live SMS)

Without DLT, SMS will not deliver to real numbers.

1. Register on a DLT portal (e.g. Jio / Airtel / Vodafone Idea DLT)  
2. Create **Entity** + **Sender ID / Header** (e.g. `BILNOT` / `BNNOTE`)  
3. Create **SMS template**, example:

```text
Your BILLNOTE OTP is ##OTP##. Valid for 10 minutes. Do not share this code.
```

4. Get template approved  
5. In MSG91 → link the approved DLT template → copy **Template ID** → `MSG91_TEMPLATE_ID`

MSG91 OTP API expects the template variable for the code (usually `OTP` / as configured in MSG91).

## 3) EC2 `.env`

```env
SMS_PROVIDER=msg91
MSG91_AUTH_KEY=your-msg91-authkey
MSG91_TEMPLATE_ID=your-template-id
# Debug only (shows OTP in UI / never leave on for real users):
# SMS_EXPOSE_OTP=true
```

Then:

```bash
cd /opt/billnote
sudo docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d --force-recreate api
```

## 4) Test without MSG91 (dev)

```env
SMS_PROVIDER=console
SMS_EXPOSE_OTP=true
```

OTP is logged in API container logs and shown on screen as **Dev OTP**.

```bash
sudo docker compose --env-file .env -f deploy/docker-compose.prod.yml logs api --tail 50
```

## 5) App flows

| Screen | Behaviour |
| --- | --- |
| Login → Password | Email or phone + password (works now) |
| Login → SMS OTP | Mobile → SMS code → login |
| Signup | Name + mobile + password → SMS OTP → account → onboarding |

## Cost note

MSG91 charges per SMS. Start with a small wallet top-up after DLT approval.
