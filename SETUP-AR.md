# تشغيل تسجيل الدخول والنقوط وAirtable

## ١. حساب Google (تسجيل الدخول)

1. افتح https://console.cloud.google.com/ واعمل مشروع جديد (أو استخدم مشروع موجود).
2. من **APIs & Services → OAuth consent screen**:
   - اختار **External**.
   - اكتب اسم التطبيق «دفتر تخرّجي» وإيميلك.
   - الصلاحيات المطلوبة بس: `openid` و `email` و `profile`.
3. من **Credentials → Create credentials → OAuth client ID**:
   - النوع: **Web application**.
   - في **Authorized JavaScript origins** حط رابط موقعك، مثل `https://daftar.example.com`.
   - لو بدك تجرّب على جهازك، زيد `http://localhost:5173`.
   - ما في داعي تعبّي Redirect URI.
4. انسخ **Client ID** (بينتهي بـ `.apps.googleusercontent.com`).

## ٢. متغيّرات Cloudflare

| الاسم | شو هو | مثال |
|---|---|---|
| `GOOGLE_CLIENT_ID` | الـ Client ID من الخطوة اللي فوق | `1234-abc.apps.googleusercontent.com` |
| `ADMIN_EMAILS` | إيميلات الأدمن، مفصولة بفواصل | `osaid@gmail.com` |
| `AIRTABLE_TOKEN` | مفتاح Airtable (سر) | — |
| `AIRTABLE_HOOK_SECRET` | كلمة سر عشوائية لربط أتمتة Airtable (اختياري، سر) | أي نص طويل |

حط `GOOGLE_CLIENT_ID` و`ADMIN_EMAILS` كـ vars في Cloudflare. أما المفاتيح، فحطها كـ secrets:

```
npx wrangler secret put AIRTABLE_TOKEN
npx wrangler secret put AIRTABLE_HOOK_SECRET
```

`OWNER_EMAIL` القديم لسّا بيشتغل، وصاحبه بيعتبر أدمن كمان.

## ٣. قاعدة البيانات

في migration جديد اسمه `drizzle/0005_auth_cliq.sql`. هو بيضيف:

- جدول المستخدمين، وجدول جلسات الدخول.
- ربط الدفتر بصاحبه.
- حقول قراءة الوصل.

طبّقه قبل ما تنشر:

```
npx wrangler d1 migrations apply <اسم-القاعدة> --remote
```

بعدها `npm run build`، وبعدها انشر.

## ٤. النقوط عبر كليك

- **صاحب الدفتر:** بيفوت على «دفاتري»، ثم «خصّص وراجع»، ثم «شكل الدفتر»، ثم «النقوط». هناك بيعمل شغلتين:
  - بيكتب اسم كليك.
  - بيكتب اسمه مثل ما بيطلع على الوصل، بالعربي والإنجليزي إذا البنك بيطلّعه بالطريقتين.
- **قراءة الوصل:** بتصير على تلفون الضيف، والملفات بتنخدم من `public/vendor/ocr` (Tesseract، عربي وإنجليزي).
  - من النص بيتبعت للخادم بس: المبلغ، ورقم العملية، والتاريخ، والأسطر اللي شكلها أسماء.
  - أرقام الحسابات والآيبان ما بتنبعت.
- **الاعتماد التلقائي:** بيصير إذا الوصل فيه اسم صاحب الدفتر، والمبلغ، ورقم عملية جديد. غير هيك، النقوط بيستنى صاحب الدفتر يوافق ويكتب المبلغ.
- **منع التكرار:** رقم العملية لازم يكون فريد على مستوى كل الدفاتر، فنفس الوصل ما بينحسب مرتين.
- **الأدمن:** بيقدر يعدّل المبلغ، أو يرجّع النقوط للمراجعة، أو يرفضه، حتى بعد الاعتماد.
- **تنبيه:** القراءة بتصير على تلفون الضيف، فضيف شاطر تقنيًا بيقدر يزوّر القراءة. عشان هيك صاحب الدفتر بيشوف صورة الوصل جنب كل نقوط، وبيقدر يطابقها مع حسابه.

## ٥. Airtable بالاتجاهين

الجداول هي Settings وPages وGifts وUsers، والحقول الجديدة انضافت للقاعدة.

**من الموقع لـ Airtable:** كل شي بينحفظ بـ Airtable تلقائيًا.

**من Airtable للموقع:** هاي التعديلات بترجع للموقع كل دقيقتين:

- بجدول **Gifts**:
  - `Status`: بتقبل `approved` أو `rejected` أو `pending`.
  - `AmountFils`: المبلغ بالفلس. مثلًا ٢٠ دينار بتنكتب `20000`.
- بجدول **Pages**:
  - `Visibility`: بتقبل `hidden` أو `published` أو `deleted`.

لو بدك التعديل يوصل فورًا بدل ما يستنى دقيقتين:

1. اعمل Automation بـ Airtable، وخلّي الـ trigger «When record updated» على هالحقول.
2. ضيف خطوة «Run script» فيها:

```js
await fetch("https://<موقعك>/api/book/airtable/hook", {method:"POST", headers:{"X-Hook-Secret":"<AIRTABLE_HOOK_SECRET>"}});
```
