# BILLNOTE SMS OTP setup (AWS SNS)

Email OTP is removed. Preferred provider for this project: **AWS SNS SMS**.

Login = **Password** + **SMS OTP**. Signup = mobile verified by SMS.

---

## AWS SNS — steps (recommended)

### 1) Region
Use **Asia Pacific (Mumbai) `ap-south-1`** (same as DynamoDB / EC2).

### 2) IAM permission (user `Akash` / jo keys `.env` mein hain)
IAM → Users → user → **Add permissions** → **Attach policies directly**:

- `AmazonSNSFullAccess`  
  (ya custom policy with at least `sns:Publish`, `sns:SetSMSAttributes`, `sns:GetSMSAttributes`)

DynamoDB permission pehle se honi chahiye.

### 3) SNS SMS sandbox (important)
Naye accounts pe SNS SMS **sandbox** hota hai:

1. AWS Console → search **SNS**
2. Left: **Text messaging (SMS)** / **Mobile** → **Phone numbers** (sandbox)
3. **Add phone number** → apna `+91…` verify (OTP AWS bhejega)
4. Sandbox mein **sirf verified numbers** pe SMS jayega

Kisi bhi number pe bhejne ke liye:

1. SNS → **Text messaging (SMS)** → **Account information** / **Exit SMS sandbox**
2. **Request production access** / raise Service Quotas case for SMS
3. Use case: `Transactional OTP for BILLNOTE login/signup on notebill.duckdns.org`
4. Approve hone ke baad kisi bhi Indian mobile pe OTP jayega

### 4) Spend limit (optional but recommended)
SNS → Text messaging → **Account preferences** / **Text messaging preferences**:

- Default spend limit aksar **$1** hota hai — badha dena (e.g. $10–20) warna SMS ruk jayenge
- Default message type: **Transactional** (OTP ke liye)

### 5) EC2 `.env`
```env
SMS_PROVIDER=sns
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
# Optional sender id (where supported; India often uses long code / default):
# SNS_SENDER_ID=BILLNOTE
# Debug only while testing:
# SMS_EXPOSE_OTP=true
```

Remove old email/MSG91 lines if present (`EMAIL_*`, `MSG91_*` not needed for SNS).

### 6) Restart API
```bash
cd /opt/billnote
sudo docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d --force-recreate api
```

### 7) Test
1. Sandbox: jis number ko SNS mein verify kiya, usi se signup/login SMS OTP  
2. Logs:
```bash
sudo docker compose --env-file .env -f deploy/docker-compose.prod.yml logs api --tail 80
```

### India note
India mein operators / regulations ke hisaab se delivery vary kar sakti hai. Agar SNS India pe consistently fail ho (sandbox ke baad bhi), DLT-based provider (MSG91) fallback rakha hai — neeche.

---

## Dev without SMS spend

```env
SMS_PROVIDER=console
SMS_EXPOSE_OTP=true
```

OTP API logs + UI **Dev OTP** mein dikhega.

---

## Optional: MSG91 fallback

```env
SMS_PROVIDER=msg91
MSG91_AUTH_KEY=...
MSG91_TEMPLATE_ID=...
```

Needs India DLT template approval.

---

## App flows

| Screen | Behaviour |
| --- | --- |
| Login → Password | Email or phone + password |
| Login → SMS OTP | Mobile → SNS SMS → login |
| Signup | Name + mobile + password → SMS OTP → onboarding |
