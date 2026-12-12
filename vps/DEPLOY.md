# نشر دفتر التخرج على الـ VPS — خطوة خطوة مع الشرح

الفكرة: التطبيق يشتغل داخل container (Docker) على سيرفرك، وnginx الموجود عندك يستقبل الزوار على HTTPS ويحوّلهم للـ container. الداتا تنحفظ خارج الـ container، ونسخة احتياطية ليلية تنعمل لها.

```
المتصفح --HTTPS--> nginx (موجود عندك) --> 127.0.0.1:3001 --> container (Node 22) --> /var/lib/graduation-book (قاعدة + صور)
```

كل الأوامر على السيرفر بتنكتب كـ root (زي ما إنت داخل). كل خطوة فيها "شو بصير" عشان تفهم قبل ما تنفّذ.

---

## الخطوة 0: قبل ما تبدأ

- إذا لوحة InterServer فيها snapshot أو نسخة احتياطية للسيرفر كامل، خد وحدة. هاي شبكة أمان لتطبيقاتك الثانية (الحوالات والجيم) لأننا رح ننصّب Docker على نفس السيرفر.
- اختار اسم الموقع، مثلاً `book.دومينك.com`. بنسميه تحت `BOOK_DOMAIN`.
- تأكد إن المنفذ 3001 فاضي (ما بنستخدمه لشي ثاني):
  ```
  ss -tlnp | grep 3001 || echo "3001 free"
  ```

## الخطوة 1: DNS

من لوحة الدومين (أو Cloudflare DNS) أضف سجل:

| Type | Name | Value |
|---|---|---|
| A | book | IP السيرفر |

شو بصير: الـ DNS هو دليل الهواتف. بدونه المتصفح ما بيعرف وين `book.دومينك.com`. إذا كان الدومين على Cloudflare خلّي السحابة رمادية (DNS only) لحد ما ينجح certbot.

تحقق: `nslookup book.دومينك.com` لازم يرجع IP السيرفر (ممكن ياخد دقايق).

## الخطوة 2: تنصيب Docker

```
apt update
apt install -y docker.io docker-compose-v2
systemctl enable --now docker
docker run --rm hello-world
docker compose version
```

شو بصير:
- `docker.io` هو Docker نفسه، و`docker-compose-v2` هو الأمر `docker compose` اللي بيشغّل عدة خدمات من ملف واحد.
- `systemctl enable` يعني يشتغل لحاله بعد أي reboot.
- تطبيقاتك تحت pm2 ما بتتأثر، Docker بيشتغل جنبها.
- إذا قال `docker-compose-v2` غير موجود، ابعتلي الخطأ.

ملاحظة أمان مهمة: Docker بيعدّل قواعد الـ firewall بنفسه وممكن يتخطى `ufw`. لهيك في `docker-compose.yml` ربطنا المنفذ على `127.0.0.1:3001` بس. يعني الـ container مش مكشوف للإنترنت، بس nginx بيوصله.

## الخطوة 3: نقل الكود للسيرفر

من جهازك (PowerShell)، داخل مجلد `graduation-book`:

```
cd "C:\Users\AMAZON BOX\Desktop\دفتر التخرج\graduation-book"
tar -czf "$env:TEMP\book.tgz" --exclude=vps/data --exclude=vps/.env lib public drizzle vps
scp "$env:TEMP\book.tgz" root@IP_السيرفر:/tmp/book.tgz
```

ثم على السيرفر:

```
mkdir -p /opt/graduation-book
tar -xzf /tmp/book.tgz -C /opt/graduation-book
ls /opt/graduation-book
```

شو بصير: ننقل بس المجلدات اللي التطبيق بدها (`lib public drizzle vps`). ما بننقل `.dev.vars` ولا `node_modules` ولا شي فيه أسرار. وبعد ما تحط المشروع على GitHub، التحديثات بتصير بأمر واحد: شوف «تحديث الموقع» بآخر الملف.

## الخطوة 4: مجلد الداتا وملف الإعدادات

```
mkdir -p /var/lib/graduation-book
chown 1000:1000 /var/lib/graduation-book
cd /opt/graduation-book/vps
cp .env.example .env
chmod 600 .env
nano .env
```

عدّل القيم:

| المتغير | القيمة |
|---|---|
| `PUBLIC_URL` | `https://BOOK_DOMAIN` بالضبط، بدون `/` بالآخر |
| `OWNER_EMAIL` | إيميل Google تبعك |
| `ADMIN_EMAILS` | إيميلات ثانية للإدارة (اختياري) |
| `GOOGLE_CLIENT_ID` | بنجيبه بالخطوة 7، خليه فاضي هلأ |
| `AIRTABLE_TOKEN` / `AIRTABLE_HOOK_SECRET` | اختياري |

شو بصير:
- `/var/lib/graduation-book` هو البيت الدائم للداتا. المستخدم `1000` هو اسم المستخدم `node` داخل الـ container، ولازم يملك المجلد عشان يكتب فيه.
- `.env` فيه أسرار، لهيك `chmod 600` (بس root بيقراه) ولا بينرفع على GitHub أبداً.
- ما تحط `DEV_LOGIN=true` هون. السيرفر أصلاً بيرفض يشتغل بهالإعداد على عنوان عام.

## الخطوة 5: شغّل التطبيق

```
cd /opt/graduation-book/vps
docker compose up -d --build
docker compose ps
docker compose logs --tail 30 book
curl -s http://127.0.0.1:3001/healthz
```

لازم تشوف `"status":"ok"` وفي اللوج سطور `migration applied`.

شو بصير:
- `--build` بيبني الصورة (image) من `Dockerfile`: Node 22 + مكتبة QR + كودك.
- `up -d` بيشغّلها بالخلفية. `restart: unless-stopped` معناه إنها ترجع لحالها إذا وقعت أو إذا السيرفر عمل reboot.
- الحدود: الـ container ما بيستهلك أكثر من 256MB ونص معالج، فمستحيل يأثر على تطبيقاتك الثانية.

## الخطوة 6: nginx و HTTPS

أولاً شوف كيف nginx عندك منظّم:

```
ls /etc/nginx/sites-enabled /etc/nginx/conf.d
```

إذا في مجلد `sites-enabled` (الأغلب):

```
cp /opt/graduation-book/vps/nginx-book.conf /etc/nginx/sites-available/book.conf
sed -i 's/BOOK_DOMAIN/book.دومينك.com/' /etc/nginx/sites-available/book.conf
ln -s /etc/nginx/sites-available/book.conf /etc/nginx/sites-enabled/book.conf
nginx -t && systemctl reload nginx
```

إذا بتستخدم `conf.d` بس، انسخ الملف هناك باسم `book.conf` بدل ما تعمل `ln`.

ثم الشهادة:

```
which certbot || apt install -y certbot python3-certbot-nginx
certbot --nginx -d book.دومينك.com
```

شو بصير:
- `nginx -t` بيفحص الإعدادات قبل التطبيق، فإذا في غلطة ما بينكسر شي.
- الملف الجديد بيجاوب بس على اسم `BOOK_DOMAIN`. مواقعك الثانية ما بتنلمس.
- `client_max_body_size 4m` ضروري: nginx بيرفض أي رفع أكبر من 1MB افتراضياً، وصور الأغلفة والإيصالات أكبر.
- certbot بيطلب شهادة مجانية من Let's Encrypt، وبيضيف جزء 443 للملف، وبيجددها تلقائياً.

افتح `https://book.دومينك.com`، لازم تشوف صفحة الدفتر.

## الخطوة 7: تسجيل الدخول بـ Google

1. افتح Google Cloud Console، APIs & Services، Credentials.
2. Create Credentials، OAuth client ID، نوع Web application.
3. بـ Authorized JavaScript origins حط `https://book.دومينك.com`.
4. انسخ الـ Client ID وحطه بـ `.env` مقابل `GOOGLE_CLIENT_ID`.
5. أعد تشغيل الـ container ليقرأ القيمة الجديدة:
   ```
   cd /opt/graduation-book/vps && docker compose up -d --force-recreate
   ```

شو بصير: Google بيتأكد إن الطلب جاي من عنوان انت سجّلته، ولهيك بنحتاج HTTPS ودومين حقيقي. التطبيق بيتحقق من توقيع الـ token بنفسه.

## الخطوة 8: اختبار يدوي

- افتح الموقع من جوالك وجهازك، وسجّل دخول بإيميلك، لازم تصير أدمن.
- اكتب صفحة وارفع صورة غلاف.
- اعمل refresh. الصفحة والصورة لازم يضلوا.

الاختبارات الآلية (`smoke-test.mjs`) اشتغلت محلياً مع `DEV_LOGIN`، وهو ممنوع على السيرفر الحقيقي، فاختبار السيرفر يدوي.

## الخطوة 9: النسخ الاحتياطي

```
chmod +x /opt/graduation-book/vps/backup.sh /opt/graduation-book/vps/restore.sh
/opt/graduation-book/vps/backup.sh
ls -lh /var/backups/graduation-book
crontab -e
```

أضف بالـ crontab:

```
0 3 * * * /opt/graduation-book/vps/backup.sh >> /var/log/graduation-book-backup.log 2>&1
```

شو بصير:
- السكربت بيطلب من SQLite نفسه نسخة سليمة (`VACUUM INTO`) لأن نسخ الملف مباشرة وقت الكتابة ممكن يطلع ملف تالف. بعدين بيضغطها مع مجلد الصور ويحتفظ بآخر 14 يوم.
- التحذير `OFFSITE_REMOTE not set` معناه إن النسخة على نفس السيرفر فقط. نسخة بنفس السيرفر بتضيع معه. الخطوة الجاية بنربط rclone مع Google Drive، وبنعملها سوا.

تجربة الاسترجاع (مهمة، وبتنعمل مرة قبل الديمو):

```
/opt/graduation-book/vps/restore.sh /var/backups/graduation-book/book-XXXX.tar.gz
```

بيسألك تكتب `yes`. ما بيحذف شي: الداتا الحالية بتنحط بمجلد `_before-restore-...`.

## الخطوة 10: سيناريوهات الديمو (جرّبهم قبل!)

1. وقوع التطبيق:
   ```
   docker exec graduation-book kill 1
   sleep 5; docker compose -f /opt/graduation-book/vps/docker-compose.yml ps
   ```
   لازم يرجع لحاله، والدفتر ما يضيع منه شي.
2. حذف الـ container والداتا باقية:
   ```
   cd /opt/graduation-book/vps && docker compose down && docker compose up -d
   ```
3. استرجاع من نسخة احتياطية: اكتب صفحة، خد نسخة، احذف الصفحة، استرجع.

## مشاكل شائعة

| الأعراض | السبب | الحل |
|---|---|---|
| 502 Bad Gateway | الـ container واقع | `docker compose ps` و`docker compose logs book` |
| رفع الصورة بيفشل (413) | حد nginx | تأكد من `client_max_body_size 4m` ثم reload |
| رسالة "الطلب من مصدر مختلف" (403) | `PUBLIC_URL` مش مطابق للعنوان | لازم يكون `https://BOOK_DOMAIN` حرفياً |
| Google بيرفض الدخول | الـ origin مش مسجّل | راجع الخطوة 7 |
| certbot فشل | DNS ما وصل أو المنفذ 80 | انتظر وتأكد من `nslookup` |
| الجلسة ما بتنحفظ | `PUBLIC_URL` بـ http | غيّره لـ https وأعد التشغيل |

## كيف ترجّع كل شي كأنو ما صار شي

```
cd /opt/graduation-book/vps && docker compose down
rm /etc/nginx/sites-enabled/book.conf && nginx -t && systemctl reload nginx
```

الداتا بتضل بـ `/var/lib/graduation-book` ولا بتنحذف.

---

## تحديث الموقع

في طريقتين. الأولى (GitHub) أسهل وأأمن، والثانية بتضل موجودة إذا احتجتها.

### الطريقة الأولى: من GitHub

الكود بيكون على GitHub، والسيرفر بيسحب آخر نسخة بأمر واحد. وبيضل عندك تاريخ لكل تعديل، وبتقدر ترجع لأي نسخة.

#### مرة وحدة: ارفع المشروع على GitHub

1. من github.com اعمل مستودع جديد (New repository) باسم `graduation-book`، واختار **Private**. ما تضيف README ولا `.gitignore`، لأنهم موجودين بالمشروع.
2. من PowerShell بمجلد المشروع:

```
cd "C:\Users\AMAZON BOX\Desktop\دفتر التخرج\graduation-book"
git add -A
git update-index --chmod=+x vps/deploy.sh vps/backup.sh vps/restore.sh
git ls-files | Select-String -Pattern "dev\.vars|\.env$|_to_delete|node_modules"
```

آخر أمر لازم ما يطبع ولا سطر. إذا طبع إشي، وقّف وما تكمّل.

```
git commit -m "دفتر التخرج: أول نسخة"
git remote add origin https://github.com/osaid-shboul/graduation-book.git
git push -u origin main
```

شو بصير:
- `.gitignore` بيمنع الأسرار والملفات الثقيلة من الرفع: `.dev.vars` و `.env` و `node_modules` ومجلد `_to_delete`. أمر `Select-String` بيتأكد من هالشي قبل ما ينرفع إشي.
- `update-index --chmod=+x` بيحفظ إن السكربتات قابلة للتشغيل. ويندوز ما بيحفظ هالمعلومة لحاله، وبدونها السيرفر بيرفض يشغّلهم.
- `.gitattributes` بيخلي نهايات الأسطر بصيغة لينكس، عشان السكربتات تشتغل على السيرفر حتى لو انحفظت من ويندوز.
- إذا `git commit` طلب اسم وإيميل: `git config --global user.name "Osaid"` و `git config --global user.email "إيميلك"`، وبعدين أعد الأمر.
- أول `git push` بيفتحلك نافذة تسجيل دخول GitHub.

#### مرة وحدة: خلّي السيرفر يقرأ من GitHub

المستودع خاص، فالسيرفر بده مفتاح بيقرأ هالمستودع بس (Deploy key):

```
mkdir -p ~/.ssh && chmod 700 ~/.ssh
ssh-keygen -t ed25519 -C "graduation-book server" -f ~/.ssh/graduation_book -N ""
cat ~/.ssh/graduation_book.pub
```

انسخ السطر اللي طلع، وحطه بـ GitHub: صفحة المستودع ← Settings ← Deploy keys ← Add deploy key. خلّي "Allow write access" **مش** معلّم.

بعدين عرّف المفتاح لـ ssh وجرّبه:

```
cat >> ~/.ssh/config <<'END'
Host github-book
  HostName github.com
  User git
  IdentityFile ~/.ssh/graduation_book
  IdentitiesOnly yes
END
ssh -T github-book
```

أول مرة بيسألك عن بصمة GitHub، اكتب `yes`. لازم تطلع جملة فيها `successfully authenticated`.

شو بصير:
- المفتاح الخاص بيضل على السيرفر، والعام بس بينحط على GitHub.
- المفتاح بيقرأ هالمستودع بس وما بيقدر يكتب عليه. لو صار إشي للسيرفر، حسابك على GitHub ومستودعاتك الثانية بيضلوا بأمان.

#### مرة وحدة: بدّل مجلد السيرفر بنسخة من GitHub

```
mv /opt/graduation-book /opt/graduation-book-old
git clone github-book:osaid-shboul/graduation-book.git /opt/graduation-book
cp /opt/graduation-book-old/vps/.env /opt/graduation-book/vps/.env
chmod 600 /opt/graduation-book/vps/.env
/opt/graduation-book/vps/deploy.sh
```

شو بصير:
- إذا `git` مش موجود على السيرفر: `apt install -y git`.
- `.env` مش على GitHub لأنه فيه أسرار، لهيك بننقله من المجلد القديم.
- الداتا والصور على `/var/lib/graduation-book` فما بتتأثر. والنسخ الاحتياطي الليلي بيضل يشتغل لأن المسار نفسه.
- المجلد القديم بيضل احتياط. بعد ما تتأكد إن الموقع شغّال بتقدر تحذفه: `rm -rf /opt/graduation-book-old`.

#### كل تحديث بعد هيك

على جهازك:

```
git add -A
git commit -m "شو عدّلت"
git push
```

على السيرفر:

```
/opt/graduation-book/vps/deploy.sh
```

شو بصير:
- `deploy.sh` بيسحب آخر نسخة من GitHub، وبيبني الـ container من جديد، وبينظّف نسخ Docker القديمة عشان ما تعبّي الديسك. ما بيلمس `.env` ولا الداتا.
- إذا في ملفات انعدّلت على السيرفر مباشرة، `git pull` بيوقف بدون ما يخرّب إشي. التعديل لازم يصير على جهازك وينرفع.
- إذا تحديث خرّب إشي: على جهازك `git revert HEAD` ثم `git push`، وعلى السيرفر `deploy.sh`. هيك بترجع النسخة اللي قبله.

### الطريقة الثانية: بدون GitHub

من جهازك (PowerShell)، نفس أوامر الخطوة 3:

```
cd "C:\Users\AMAZON BOX\Desktop\دفتر التخرج\graduation-book"
tar -czf "$env:TEMP\book.tgz" --exclude=vps/data --exclude=vps/.env lib public drizzle vps
scp "$env:TEMP\book.tgz" root@IP_السيرفر:/tmp/book.tgz
```

على السيرفر:

```
tar -xzf /tmp/book.tgz -C /opt/graduation-book
cd /opt/graduation-book/vps && docker compose up -d --build
docker compose logs --tail 20 book
```

إذا صار السيرفر بياخد من GitHub، ما تستعمل هالطريقة: الملفات اللي بتنقلها هيك بتنحسب تعديلات على السيرفر، و `git pull` بعدها بيوقف.

### بعد أي تحديث

شو بصير بالبناء:
- خلال البناء بيشتغل `vps/build.mjs`: بيجمع ملفات كل صفحة بملف CSS واحد وملف JS واحد، وبيحط ختم إصدار على الصور والخطوط، وبيعمل نسخ مضغوطة (Brotli و gzip) من كل الملفات النصية. ملفاتك الأصلية ما بتتغير، بس النسخة اللي جوا الـ container.
- أول بناء بعد تحديث السرعة بياخد دقيقة أو دقيقتين زيادة، لأنه بنزّل `sharp` (لتصغير الصور) و `esbuild` (لجمع الملفات).
- الداتا والصور ما بتنلمس: هي على `/var/lib/graduation-book`.
- النسخ المصغّرة من الصور بتنعمل لحالها أول مرة حدا بيفتح الصورة، وبتنحفظ بـ `/var/lib/graduation-book/variants`. هاي مش ضروري تدخل بالنسخ الاحتياطي لأنها بترجع تنعمل لحالها.

تحقق إن الضغط شغّال (لازم يطلع `content-encoding: br`):

```
curl -sI -H "Accept-Encoding: br" https://BOOK_DOMAIN/landing.html | grep -i -E "content-encoding|cache-control"
```

## اختياري: HTTP/2 في nginx

HTTP/2 بيخلي المتصفح يجيب كل الملفات على اتصال واحد بدل ستة، وهذا بيفرق على التلفون. شوف رقم نسخة nginx:

```
nginx -v
```

افتح `/etc/nginx/sites-available/book.conf` ودوّر على السطر اللي ضافه certbot: `listen 443 ssl;`
- إذا nginx أقدم من 1.25: غيّره لـ `listen 443 ssl http2;`
- إذا 1.25 أو أحدث: خليه زي ما هو، وضيف تحته سطر `http2 on;`

بعدين:

```
nginx -t && systemctl reload nginx
```

ملاحظة: بالنسخ الأقدم من 1.25، `http2` بينطبق على كل مواقع HTTPS على نفس السيرفر (زي الحوالات والجيم). هذا آمن وبيسرّعهم كمان، بس حبيت تعرف.

إذا `nginx -t` طلع خطأ، رجّع السطر زي ما كان. الموقع بيشتغل تمام بدون هالخطوة.
