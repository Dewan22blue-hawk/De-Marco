# Social & Omnichannel Automation Hub — Panduan Setup Meta Group & Chatwoot

Dokumen ini menjelaskan cara menghubungkan **De-Marco Automation Hub** (`/dashboard/automation`) dengan **Meta Group (WhatsApp Business Cloud API, Instagram Business, Facebook Page)** dan **Chatwoot Bridge Connector**.

---

## 1. Environment Variables (`.env.local`)

Tambahkan variabel berikut pada server produksi / `.env.local` De-Marco:

```bash
# Enkripsi AES-256-GCM untuk token Meta & Chatwoot (opsional jika AI_KEY_ENCRYPTION_SECRET sudah diisi)
INTEGRATION_ENCRYPTION_SECRET=64_hex_char_atau_32_byte_random_secret

# Opsional: Hanya diperlukan jika ingin mengaktifkan tombol "One-Click Connect Meta OAuth"
# Tanpa variabel ini, Anda tetap langsung bisa memakai mode "System User Token / WABA Manual" di UI!
META_APP_ID=
META_APP_SECRET=
META_WEBHOOK_VERIFY_TOKEN=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 2. Menerapkan Migrasi Database (Supabase Online)

Jalankan migrasi additive berikut pada proyek **Supabase Online** Anda (melalui `npx supabase db push` atau SQL Editor Supabase):

- `supabase/migrations/20261230000001_social_automation_hub.sql`

Migrasi ini menyiapkan:
- Kolom terenkripsi & metadata Meta (`waba_id`, `phone_number_id`, `page_id`, `ig_business_account_id`) pada `public.social_accounts`.
- Tabel `public.chatwoot_integrations` (1-to-1 per organisasi, dengan `REVOKE SELECT` pada kolom token terenkripsi).
- Tabel `public.automation_rules`, `public.automation_executions` (dilengkapi unique partial index idempotency), dan `public.whatsapp_templates`.
- Permission RBAC `automation.read`, `automation.create`, `automation.update`, `automation.delete`.

---

## 3. Menjalankan & Menghubungkan Chatwoot (Self-Hosted / Cloud)

### A. Quick Self-Hosted Chatwoot (Docker Compose)
Jika Anda belum memiliki server Chatwoot, gunakan stack resmi Chatwoot (`docker-compose.production.yaml` dari dokumentasi resmi Chatwoot) atau gunakan **Chatwoot Cloud** (`https://app.chatwoot.com`).

### B. Menghubungkan Channel Meta ke Chatwoot
Di dalam dashboard Chatwoot Anda (`Settings -> Inboxes -> Add Inbox`):
1. **WhatsApp:** Pilih **WhatsApp Cloud** -> masukkan `Phone Number ID`, `Business Account ID`, dan `System User API Key` dari Meta Business Suite (atau gunakan *Embedded Signup*).
2. **Instagram:** Pilih **Instagram** -> login ke akun Instagram Professional yang terhubung dengan Facebook Page.
3. **Facebook Messenger:** Pilih **Messenger** -> otorisasi Facebook Page brand Anda.

### C. Menghubungkan Chatwoot ke De-Marco Bridge Connector
1. Di Chatwoot, buka **Profile Settings** (pojok kiri bawah) -> salin **Access Token** (`api_access_token`). Catat juga **Account ID** dari URL Chatwoot (`/app/accounts/<ACCOUNT_ID>/...`).
2. Di De-Marco, buka **Automation Hub (`/dashboard/automation`) -> Tab Channels -> Kartu Chatwoot Omnichannel Bridge**.
3. Masukkan:
   - **Chatwoot Base URL** (contoh: `https://app.chatwoot.com` atau `https://chat.domainanda.com`)
   - **Account ID** (contoh: `1`)
   - **API Access Token** (disimpan terenkripsi AES-256-GCM)
   - **Webhook Secret** (string rahasia unik untuk verifikasi webhook)
4. Klik **Simpan & Verifikasi Koneksi** untuk memetakan daftar Inbox WA/IG/FB secara otomatis.
5. Salin **Webhook Endpoint URL** yang ditampilkan di kartu Chatwoot De-Marco:
   ```text
   https://<domain-demarco-anda>/api/webhooks/chatwoot?org=<organization_id>&token=<webhook_secret>
   ```
   *(Atau kirim header `x-demarco-webhook-secret: <webhook_secret>` bila menggunakan proxy/n8n).*
6. Tempel URL tersebut di Chatwoot pada menu **Settings -> Integrations -> Webhooks -> Add new webhook**, dan centang event `message_created` serta `conversation_created`.

---

## 4. Menghubungkan Meta Group untuk Auto-Post & Broadcast Langsung

Di **Automation Hub -> Tab Channels -> Meta Group Channels**:
- **Mode A (One-Click Meta OAuth):** Klik **Connect with Meta** (aktif otomatis jika `META_APP_ID` dan `META_APP_SECRET` terpasang).
- **Mode B (Manual System User Token — Siap Tanpa App Review):**
  - **Instagram Business:** Masukkan `IG Business Account ID` dan `Page/System User Access Token` (`instagram_basic`, `instagram_content_publish`).
  - **Facebook Page:** Masukkan `Facebook Page ID` dan `Page Access Token` (`pages_manage_posts`, `pages_read_engagement`).
  - **WhatsApp Business (WABA):** Masukkan `Phone Number ID`, `WABA ID`, dan `System User Token` (`whatsapp_business_messaging`, `whatsapp_business_management`). Setelah tersambung, klik **Sync WA Templates** untuk menarik daftar template resmi berstatus `APPROVED`.
