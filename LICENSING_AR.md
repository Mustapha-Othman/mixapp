# الترخيص (تفعيل بدون إنترنت + عبر الإنترنت)

المشروع يفرض الآن التراخيص الموقّعة داخل `Electron main process`.

## ما الذي تم تنفيذه

- التحقق من غلاف الترخيص الموقّع داخل `src/main/licenseManager.js`
- ربط الترخيص بالجهاز (بصمة الجهاز `device hash`)
- تخزين الترخيص محليًا بشكل مشفر (`Electron safeStorage` عند توفره)
- بوابة ترخيص عامة على IPC (`licenseRequired` افتراضيًا = `true`)
- شاشة تفعيل قبل تسجيل الدخول داخل الواجهة
- تفعيل عبر الإنترنت (`api:license:activateOnline`)
- تفعيل بدون إنترنت بنمط challenge/response (`api:license:saveChallenge`, `api:license:import`)
- دعم فترة السماح بعد انتهاء الترخيص (`gracePeriodDays`)
- فرض الميزات:
  - `core` لتشغيل التطبيق الأساسي
  - `reports` للتقارير وواجهات التدقيق

## صيغة الترخيص

غلاف الترخيص JSON:

```json
{
  "payload": {
    "version": 2,
    "licenseId": "...",
    "customerName": "...",
    "customerEmail": "...",
    "issuedAt": "ISO",
    "notBefore": "ISO",
    "expiresAt": "ISO",
    "gracePeriodDays": 7,
    "allowedOfflineDays": 90,
    "maxDevices": 1,
    "features": ["core"],
    "deviceFingerprintHash": "sha256-hex",
    "fingerprint": {
      "schema": "unolitesystem-v2",
      "threshold": 75,
      "components": {
        "machineGuid": { "hash": "sha256-hex", "weight": 25, "stable": true }
      }
    },
    "metadata": {}
  },
  "signature": "base64",
  "keyId": "optional"
}
```

التطبيق يتحقق من التوقيع عبر المفتاح العام ويرفض أي ترخيص غير صالح أو قديم v1 أو لا يحقق درجة مطابقة الجهاز المطلوبة.

## 1) إنشاء المفاتيح (مرة واحدة)

```bash
yarn license:keys
```

يتم إنشاء الملفات داخل `license/keys/`:
- `private.pem` (سري، لا يتم تضمينه مع التطبيق)
- `public.pem` (يتم تضمينه مع التطبيق)
- `public.b64.txt` (للاستخدام عبر متغيرات البيئة)

## 2) إعداد المفتاح العام داخل التطبيق

في وضع التطوير يمكن ضبط واحد من المتغيرات التالية قبل تشغيل التطبيق:

- `UNOLITESYSTEM_LICENSE_PUBLIC_KEY` (نص PEM، ويدعم `\n`)
- `UNOLITESYSTEM_LICENSE_PUBLIC_KEY_B64` (PEM بصيغة base64)
- `UNOLITESYSTEM_LICENSE_PUBLIC_KEY_PATH` (مسار ملف PEM)

في نسخ الإنتاج المجمعة يتم تجاهل override الخاص بالمفتاح العام من متغيرات البيئة. التطبيق يقرأ `license/public-key.pem` المضمن داخل حزمة التطبيق الموقعة.

اختياري في التطوير للتفعيل عبر الإنترنت:

- `UNOLITESYSTEM_LICENSE_ACTIVATION_ENDPOINT`

في نسخ الإنتاج المجمعة يكون عنوان خادم التفعيل ثابتًا داخل كود التطبيق حتى لا يستطيع المستخدم توجيه التفعيل أو الوقت الموثوق عبر متغيرات البيئة.

## 3) التفعيل بدون إنترنت (Challenge/Response)

### على جهاز العميل (بدون إنترنت)

- في شاشة التفعيل داخل التطبيق اضغط `حفظ ملف التحدي بدون إنترنت`
- انقل ملف JSON الناتج إلى جهاز إصدار التراخيص

### على جهاز إصدار التراخيص

أصدر ترخيصًا مربوطًا بالجهاز من ملف التحدي:

```bash
node scripts/license/issue-license.mjs \
  --private-key license/keys/private.pem \
  --challenge /path/to/challenge.json \
  --customer "Customer Name" \
  --customer-email owner@example.com \
  --expires-at 2027-12-31T23:59:59.000Z \
  --features core,reports \
  --max-devices 1 \
  --grace-days 7 \
  --out /tmp/customer-license.json
```

### الرجوع إلى جهاز العميل

- استورد ملف الترخيص الناتج عبر زر `استيراد ملف الترخيص`

## 4) التفعيل عبر الإنترنت (اختياري)

شغّل خادم التفعيل التجريبي المرفق:

```bash
cp license/activation-codes.example.json license/activation-codes.json
node scripts/license/mock-server.mjs \
  --private-key license/keys/private.pem \
  --codes-file license/activation-codes.json \
  --port 8787
```

اضبط عنوان الخادم داخل التطبيق:

```bash
export UNOLITESYSTEM_LICENSE_ACTIVATION_ENDPOINT=http://localhost:8787/activate
```

ثم فعّل من داخل التطبيق باستخدام رمز التفعيل.

## 5) قائمة أمان للإنتاج

- احفظ مفتاح التوقيع الخاص بعيدًا عن أجهزة المطورين (يفضل HSM/KMS)
- استخدم code signing لحزم Electron (macOS + Windows)
- أبقِ تحقق الترخيص داخل main process (مطبق بالفعل)
- استخدم مدد ترخيص قصيرة مع تجديد منتظم (للسحب/الإبطال)
- راقب عمليات التفعيل وطبّق حدود الأكواد والأجهزة على الخادم
- اعتبر التفعيل بدون إنترنت وسيلة مقاومة عبث وليس حماية مطلقة

ملاحظة: النسخ المجمعة تحتاج توفر `safeStorage` لحفظ بيانات الترخيص.
