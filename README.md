<div dir="rtl">

# مِرسال

إضافة كروم بتنقل الحاجات المحفوظة (Saved) على فيسبوك لملف CSV على جهازك، وتشيلها من الـ Saved بدوسة واحدة.

لو عندك مئات البوستات والفيديوهات والروابط في الـ Saved ومش بترجعلها، مِرسال بيخليك تطلّعها في ملف واحد مترتب. الملف ده تقدر تفتحه في Excel أو Google Sheets، أو تديه لأي AI (زي Claude أو ChatGPT) يرتّبهولك ويقولك إيه اللي يستاهل.

## بيعمل إيه

- **زرار على كل حاجة في صفحة الـ Saved:**
  - «صدّر وامسح»: بيسجّل الحاجة في الملف، وبعدها يعمل Unsave.
  - «صدّر بس من غير مسح»: بيسجّلها بس.
- **المسح على مهلك:** واحدة كل 3 ثواني بالكتير، حتى لو دوست بسرعة. مفيش أي لوب أوتوماتيك بيمسح لوحده، عشان فيسبوك مايشكّش في الحساب.
- **لو المسح فشل:** الكارت بيقولك، وتقدر تجرّب تاني أو تتأكد بنفسك.
- **«ابعت الملف»:** بيحفظ كل اللي اتصدّر في ملف واحد:
  `Downloads/fb-saved/fb-saved.csv`
  وكل مرة بيكتب فوق النسخة القديمة، فعندك دايمًا ملف واحد بآخر حاجة.
- **حفظ أوتوماتيك (اختياري):** مقفول من الأول. لو فتحته، الملف بيتحدّث لوحده بعد كل نقلة.
- **بيعرف النوع لوحده:** فيديو، أو بوست، أو لينك، إلخ.

## الملف فيه إيه

<div dir="ltr">

| column | meaning |
|---|---|
| `n` | row number |
| `exported_at` | when it was exported |
| `status` | `exported` / `moved` (unsaved) / `failed` |
| `kind` | video, post, link… |
| `title` | the item's title |
| `details` | extra text from the card |
| `url` | the link |

</div>

الملف UTF-8 (فيه BOM)، فالعربي بيظهر صح في Excel.

## التسطيب (دقيقتين)

الإضافة مش على Chrome Web Store، فبتتسطّب يدوي:

1. نزّل الكود: من فوق في الصفحة دي، دوس **Code** ← **Download ZIP**، وفك الضغط.
   (أو لو عندك git: `git clone https://github.com/hazem2294/mirsal.git`)
2. افتح كروم وروح على:
   `chrome://extensions`
3. شغّل **Developer mode** (فوق على اليمين).
4. دوس **Load unpacked**، واختار الفولدر اللي فكّيته (الفولدر اللي فيه `manifest.json`).
5. افتح الـ Saved على فيسبوك:
   https://www.facebook.com/saved
   هتلاقي أزرار مِرسال على كل حاجة، ولوحة صغيرة فيها زرار «ابعت الملف».

شغّالة على كروم وأي متصفح مبني عليه (Edge، Brave، Arc…).

**التحديث:** نزّل النسخة الجديدة مكان القديمة، وادوس ↻ على الإضافة في `chrome://extensions`.

## الخصوصية

- كل حاجة بتحصل على جهازك. مفيش سيرفر، ومفيش أي داتا بتتبعت لأي حد.
- الإضافة بتشتغل على `facebook.com` بس.
- الصلاحيات:
  - `storage`: عشان تفتكر إيه اللي اتصدّر.
  - `downloads`: عشان تحفظ ملف الـ CSV.

## ملاحظات

- فيسبوك بيغيّر شكل صفحاته كل شوية. لو الأزرار اختفت أو المسح وقف، افتح Issue هنا.
- الواجهة بالعامية المصرية.

## شكر

- طريقة لقي البوستات في صفحة الـ Saved متاخدة من إضافة
  [bouiboui/facebook-saved](https://github.com/bouiboui/facebook-saved).
- الخطوط: Lalezar، وReadex Pro، وIBM Plex Sans Arabic، تحت رخصة SIL Open Font License (موجودة في `fonts/OFL-LICENSE.txt`).

</div>

---

## English

**Mirsal** is a Chrome extension that exports your Facebook **Saved** items to a CSV file and unsaves them with one click per item.

- Adds an "export & unsave" / "export only" button to every item on `facebook.com/saved`.
- Unsaves are queued (max one every 3 seconds). No automatic loops.
- Writes everything to `Downloads/fb-saved/fb-saved.csv` (UTF-8 with BOM, overwritten each time). Columns: `n, exported_at, status, kind, title, details, url`.
- 100% local: no servers, no tracking. Permissions: `storage`, `downloads`. Runs only on `facebook.com`.
- UI is in Egyptian Arabic.

**Install:** Download ZIP (or `git clone`) → open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → pick the folder containing `manifest.json` → open https://www.facebook.com/saved.

Post-finding logic adapted from [bouiboui/facebook-saved](https://github.com/bouiboui/facebook-saved). Fonts under the SIL Open Font License.
