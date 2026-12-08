# Research: بهترین روش‌ها برای استودیوی خرید از ترکیه

تاریخ research: ۱۷ آذر ۱۴۰۵ (۸ دسامبر ۲۰۲۶).
اصطلاحات طبق `GLOSSARY.md` است. هر ادعا یک لینک منبع دارد. چیزی که تأیید نشد با برچسب **«تأیید نشد»** آمده است.

## خلاصه: ۱۰ پیشنهاد اصلی (به ترتیب ارزش)

1. **منبع نرخ بازار:** `navasan.tech` منبع اصلی، `alanchand` منبع پشتیبان، و ورود دستی به‌عنوان آخرین راه. هر دو API مستند دارند و لیر (`try`) را می‌دهند. ← **فاز ۱** (ticket 11)
2. **فرمول اقساطی را درست کن:** اگر کارمزد سرویس اقساطی درصدی از مبلغ تراکنش است، قیمت اقساطی باید «تک‌فروشی ÷ (۱ − کارمزد)» باشد، نه «تک‌فروشی × (۱ + کارمزد)». وگرنه سود اقساطی از تک‌فروشی کمتر می‌شود. ← **فاز ۱**
3. **cookie با پرچم `Secure` روی `http://` وای‌فای کار نمی‌کند.** `HttpOnly` و `SameSite=Strict` بگذار، بدون `Secure`. رمز با `crypto.scrypt` hash شود. ← **فاز ۱**
4. **پشتیبان امن:** فایل پایگاه داده را مستقیم کپی نکن. از `backup()` در `node:sqlite` (از Node 22.16) یا `VACUUM INTO` استفاده کن. خود پایگاه داده بیرون از iCloud Drive بماند. زمان‌بندی با `launchd`. ← **فاز ۱**
5. **ارقام فارسی در ورودی‌ها را به ارقام لاتین تبدیل کن.** `Number("۱۲۳")` در JavaScript برابر `NaN` است. ← **فاز ۱**
6. **«درصد سود» در spec در واقع markup است (روی قیمت تمام‌شده)، نه margin.** برچسب را روشن کن و حاشیه‌ی واقعی (سود ÷ قیمت فروش) را هم نشان بده. ← **فاز ۱**
7. **«نرخ سربه‌سر» را نشان بده:** نرخ روشی که سود تک‌فروشی در آن صفر می‌شود. از سناریوی ۵٪ و ۱۰٪ گویاتر است و ارزان است. ← **فاز ۱**
8. **نرخ بازار را با خرید و فروش جدا ذخیره کن.** کارمزد پنهان با نرخ «فروش» بازار حساب شود. نرخ «حواله‌ی لیر» (`try_hav`) هم گزینه‌ی مقایسه باشد. ← **فاز ۱**
9. **«اعتبار قیمت» برای مشتری:** هر قیمت فروش تاریخ و مهلت اعتبار داشته باشد (مثلاً «تا ۲۴ ساعت»)، چون نرخ روش هر روز عوض می‌شود. ← **فاز ۲** (یک فیلد ساده در فاز ۱ کافی است)
10. **افزونه‌ی مرورگر با content script** تنها راه واقع‌بینانه‌ی خواندن قیمت Trendyol است. API رسمی Trendyol فقط برای فروشنده‌هاست. ← **فاز ۳ یا ۴**

---

## ۱. محصولات مشابه و نمونه‌های قبلی (prior art)

### ابزارهایی که پیدا شد

| ابزار | چه می‌کند | چه چیزی به درد ما می‌خورد |
|---|---|---|
| Shopify (راهنمای landed cost) | قیمت تمام‌شده = خرید + حمل + گمرک + بیمه + سربار + کارمزدها ([منبع](https://www.shopify.com/blog/landed-cost)) | **سربار هر کالا:** هزینه‌ی ماهانه ÷ تعداد کالای فروخته‌شده در ماه ([منبع](https://www.shopify.com/blog/landed-cost)) |
| Shopify Stocky | تقسیم هزینه‌ی حمل یک سفارش بین کالاها به نسبت مبلغ ([منبع](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/inventory-management/stocky/reporting/average-unit-cost)) | برای «تجمیع سفارش» در فاز ۲ |
| اپ Landed Cost Receiving | تقسیم کرایه و گمرک به نسبت مبلغ، تعداد یا وزن ([منبع](https://apps.shopify.com/landed-cost-receiving)) | سه روش تقسیم کرایه در بسته‌ی مشترک |
| Vendoo (ابزار reseller) | سود = فروش − بهای کالا − کارمزد بازار − کرایه؛ گزارش پرفروش‌ترین برند و دسته؛ خروجی CSV ([منبع](https://help.vendoo.co/en/articles/6260263-profit-revenue-tracking)، [منبع](https://help.vendoo.co/en/articles/6260294-vendoo-business-analytics)) | داشبورد سود به تفکیک برند و دسته (فاز ۵) |
| Buyee (خرید واسطه‌ای از ژاپن) | کارمزد ثابت هر سفارش، کرایه‌ی داخلی، و کرایه‌ی بین‌المللی که **بعد از وزن‌کشی در انبار** قطعی می‌شود ([منبع](https://buyee.jp/helpcenter/guide/fees?lang=en)، [منبع](https://buyee.jp/helpcenter/guide/shipping-method?lang=en)) | همان مدل **کرایه‌ی علی‌الحساب** و **کرایه‌ی تسویه‌شده** که در brief آمده |
| MyUS (forwarder آمریکا) | تجمیع چند بسته در یک بسته، و وزن حجمی (طول × عرض × ارتفاع ÷ ۱۳۹ به اینچ) ([منبع](https://www.myus.com/faq/shipping-consolidation/what-is-dimensional-weight/)، [منبع](https://www.myus.com/benefits/shipping/consolidation/)) | پرسیدن از واسطه درباره‌ی وزن حجمی برای کاپشن |

### ابزار ایرانی «خرید از ترکیه»
ماشین‌حساب عمومی و مستندی برای «قیمت Trendyol به تومان» پیدا نشد. جست‌وجو فقط مبدل‌های ارز دیجیتال آورد. **تأیید نشد** که سرویس ایرانی مشابهی با مستندات عمومی وجود دارد.

### قابلیت‌هایی که این محصول ندارد و ارزش دارد
- **سربار ماهانه‌ی تقسیم‌شده:** فیلد «هزینه‌ی ثابت جانبی» را می‌شود با یک کمک‌حساب پر کرد: (هزینه‌ی ماهانه‌ی اینترنت، VPN، بسته‌بندی، تبلیغ) ÷ تعداد فروش ماهانه. ← فاز ۱ (اختیاری)
- **کارمزد پرداخت:** Shopify کارمزد تراکنش را جزو قیمت تمام‌شده می‌داند ([منبع](https://www.shopify.com/blog/landed-cost)). برای کاربر یعنی کارمزد کارت‌به‌کارت یا درگاه. ← فاز ۲
- **تقسیم کرایه‌ی بسته‌ی مشترک** به نسبت وزن یا مبلغ. ← فاز ۲
- **گزارش سود به تفکیک برند و دسته** مثل Vendoo. ← فاز ۵

---

## ۲. بهترین روش‌های قیمت‌گذاری

### اجزای قیمت تمام‌شده
فرمول Shopify: بهای خرید + حمل و گمرک + هزینه‌های ارسال (با بیمه) + سربار + بقیه‌ی کارمزدها و مالیات‌ها ([منبع](https://www.shopify.com/blog/landed-cost)).
در مدل واسطه‌ی فعلی، گمرک و حمل داخل «نرخ روش + کرایه» است. پس فقط سربار و کارمزد پرداخت جا می‌ماند. spec با «هزینه‌ی ثابت جانبی» و «ذخیره‌ی ریسک» این را پوشش می‌دهد.

### margin در برابر markup
- **markup** سود را بر **هزینه** تقسیم می‌کند. **margin** سود را بر **قیمت فروش** ([منبع](https://www.shopify.com/blog/markup-vs-margin-whats-the-difference)).
- مثال Shopify: کالای ۴۰ دلاری با فروش ۵۰ دلار: markup ۲۵٪، margin ۲۰٪ ([منبع](https://www.shopify.com/blog/markup-vs-margin-whats-the-difference)).
- Shopify هشدار می‌دهد که markup ۳۰٪ با margin ۳۰٪ یکی نیست و قاطی کردنشان سود را کم می‌کند ([منبع](https://www.shopify.com/blog/how-to-price-your-product)).

⚠️ **تضاد با spec:** در spec، «قیمت فروش = قیمت تمام‌شده + درصد سود × قیمت تمام‌شده». این **markup** است. ولی GLOSSARY اسمش را «حاشیه‌ی سود (Margin)» گذاشته. پیشنهاد: فرمول بماند، ولی برچسب فرم «درصد سود روی قیمت تمام‌شده» باشد و در نتیجه «حاشیه‌ی واقعی = سود ÷ قیمت فروش» هم نمایش داده شود.

### قیمت روانی (charm pricing)
- پژوهش Thomas و Morwitz (۲۰۰۵) نشان داد اثر «۹ آخر» فقط وقتی هست که **رقم سمت چپ** عوض شود، مثل ۲.۹۹ در برابر ۳.۰۰ ([منبع](https://ideas.repec.org/a/oup/jconrs/v32y2005i1p54-64.html)، [منبع](https://www.sciencedaily.com/releases/2005/06/050607030351.htm)).
- نتیجه برای این محصول: پایان ۹۹۰٬۰۰۰ (مثلاً ۱۵٬۹۹۰٬۰۰۰ به‌جای ۱۶٬۰۰۰٬۰۰۰) رقم چپ را عوض می‌کند و اثر دارد. پایان ۴۹۰٬۰۰۰ (۱۵٬۴۹۰٬۰۰۰ به‌جای ۱۵٬۵۰۰٬۰۰۰) رقم چپ را عوض نمی‌کند. پس اثر روانی‌اش ضعیف‌تر است، ولی ظاهر مرتب و قیمت کمتر دارد. این برداشت از پژوهش است، نه آزمون روی بازار ایران (**تأیید نشد** برای قیمت‌های تومانی).
- پیشنهاد: الگوی رُند در تنظیمات باشد (فقط ۹۹۰، یا ۴۹۰ و ۹۹۰). مقدار اضافه‌ای که رُند به سود می‌دهد (تا نزدیک ۵۰۰ هزار تومان) جدا نمایش داده شود.

### ذخیره‌ی ریسک ارز در ارز پرنوسان
- نوسان واقعی: در همین روز research، لیر در tgju حدود ۵۷٬۳۰۰ ریال (۵٬۷۳۰ تومان) بود ([منبع](https://www.tgju.org/profile/price_try)) و در alanchand خرید ۵٬۶۶۰ و فروش ۵٬۸۳۰ تومان ([منبع](https://alanchand.com/currencies-price/try)). یعنی فاصله‌ی خرید و فروش خودش حدود ۳٪ است.
- مدل کاربر **پیش‌فروش** است (اول پست، بعد خرید). پس ریسک اصلی، فاصله‌ی زمانی «گفتن قیمت به مشتری» تا «پرداخت به واسطه» است. این توصیه از تحلیل خود مدل کسب‌وکار است، نه از منبع بیرونی.
- پیشنهادها:
  - **نرخ سربه‌سر:** نرخ روشی که سود صفر می‌شود. فرمول ساده است و با سناریوی ارز هم‌خوان است. ← فاز ۱
  - **مهلت اعتبار قیمت** روی هر قیمت فروش و هر محتوا. ← فاز ۲
  - **گرفتن پیش‌پرداخت** هم‌زمان با سفارش، تا خرید زود انجام شود. ← فاز ۲

### چند سطح قیمت (تک‌فروشی، همکار، اقساطی)
- سرویس‌های اقساطی ایرانی از فروشنده کارمزد می‌گیرند. مثلاً سلام‌پی: «کارمزد پذیرنده ۵ درصد مبلغ تراکنش است» ([منبع](https://basalam.com/blog/salampay-inpersooon/)). کارمزد اسنپ‌پی و بقیه عمومی نیست و در قرارداد تعیین می‌شود ([منبع](https://www.zarinpal.com/blog/%D8%A8%D8%B1%D8%AA%D8%B1%DB%8C%D9%86-%D8%AF%D8%B1%DA%AF%D8%A7%D9%87-%D9%BE%D8%B1%D8%AF%D8%A7%D8%AE%D8%AA-%D8%A7%D9%82%D8%B3%D8%A7%D8%B7%DB%8C/)).
- ⚠️ **تضاد با spec:** اگر کارمزد درصدی از **مبلغ تراکنش** (قیمت اقساطی) است، با فرمول spec (تک‌فروشی × ۱.۱۰) پول خالص = ۱.۱۰ × ۰.۹۰ = ۰.۹۹ تک‌فروشی. یعنی فروش اقساطی کمی **کم‌سودتر** از تک‌فروشی می‌شود. فرمول درست: قیمت اقساطی = تک‌فروشی ÷ (۱ − کارمزد). با ۱۰٪ یعنی ضریب ۱.۱۱۱. رُند رو به بالا گاهی این فاصله را می‌پوشاند، ولی نه همیشه.
- قیمت همکار (عمده): Shopify راهنمای جدا برای قیمت عمده و خرده دارد ([منبع](https://www.shopify.com/blog/product-pricing-for-wholesale-and-retail)). مدل spec (درصد سود کمتر) با آن هم‌خوان است.

---

## ۳. منبع نرخ بازار لیر (برای ticket 11)

### مقایسه‌ی منابع

| منبع | API رسمی و مستند؟ | لیر دارد؟ | هزینه | شرایط مهم |
|---|---|---|---|---|
| **navasan.tech** | بله. `GET http://api.navasan.tech/latest/?api_key=...&item=try` ([منبع](https://navasan.tech/webserviceguide/)) | بله: `try` و `try_hav` (حواله‌ی لیر) ([منبع](https://navasan.tech)) | رایگان: ۱۲۰ درخواست در ماه، ۳ ماه، تمدیدنشدنی، به‌روزرسانی هر ۲ ساعت. استاندارد: ۳۰ دلار ۶ ماه یا ۵۵ دلار سالانه ([منبع](https://navasan.tech)) | کلید از ربات تلگرام `@navasan_contact_bot`. پرداخت با USDT ([منبع](https://navasan.tech)). صفحه‌ی شرایط استفاده پیدا نشد (**تأیید نشد**). |
| **alanchand** | بله. `GET https://api.alanchand.com/?type=currencies&symbols=try` با `Authorization: Bearer` ([منبع](https://alanchand.com/en/media/api)) | بله، `try` ([منبع](https://alanchand.com/en/media/api)) | Basic (ارز و طلا): ۲۵ USDT سه‌ماهه یا ۷۰ USDT سالانه، ۱٬۰۰۰ درخواست در روز. تست رایگان ۳ روزه ([منبع](https://alanchand.com/en/media/api)) | توکن فقط سمت سرور. پیشنهاد cache حدود ۲ دقیقه. «قیمت‌ها صرفاً جنبه‌ی اطلاع‌رسانی دارند و ملاک معامله نیستند» ([منبع](https://alanchand.com/en/media/api)، [منبع](https://alanchand.com/currencies-price/try)) |
| **tgju.org** | API عمومی ندارد. لینک «وب سرویس» به persianapi.com می‌رود ([منبع](https://github.com/amiranmanesh/tgju-api-go)، [منبع](https://www.tgju.org/profile/price_try)) | صفحه‌ی لیر دارد (به ریال) ([منبع](https://www.tgju.org/profile/price_try)) | — | متن صفحه: «هر گونه کپی برداری از محتوا … صرفا با موافقت مکتوب مجاز می باشد» ([منبع](https://www.tgju.org/profile/price_try)). پس scrape کردنش ریسک حقوقی و شکنندگی دارد. |
| **bonbast** | بله، با POST و `hash` ([منبع](https://www.bonbast.com/webmaster)) | **تأیید نشد** (فقط «28+ currencies» گفته) | از ۴۵۰ دلار در سال، بدون نسخه‌ی رایگان ([منبع](https://www.bonbast.com/webmaster)) | برای یک فروشنده‌ی تک‌نفره گران است. |
| **priceto.day (PriceDB)** | API رایگان بدون کلید ([منبع](https://github.com/margani/pricedb)) | **تأیید نشد** (فقط دلار، یورو، پوند ذکر شده) | رایگان | داده‌اش از tgju است ([منبع](https://github.com/margani/pricedb)). |

### پیشنهاد
- **منبع اصلی: navasan.tech.** دلیل‌ها:
  - endpoint مستند، ساده و با `item=try` ([منبع](https://navasan.tech/webserviceguide/)).
  - پاسخ زمان به‌روزرسانی (`timestamp`) و تاریخ شمسی (`date`) دارد ([منبع](https://navasan.tech/webserviceguide/)). این برای هشدار «نرخ بازار قدیمی» لازم است.
  - نرخ **حواله‌ی لیر** (`try_hav`) هم دارد ([منبع](https://navasan.tech)). واسطه احتمالاً با حواله پرداخت می‌کند، پس این نرخ برای کارمزد پنهان منصفانه‌تر است (این برداشت است، **تأیید نشد**).
  - نسخه‌ی رایگان (۱۲۰ درخواست در ماه، یعنی حدود ۴ در روز) برای cache چندساعته کافی است، ولی بعد از ۳ ماه تمام می‌شود ([منبع](https://navasan.tech)).
- **منبع پشتیبان: alanchand.** مستند است، لیر دارد، خرید و فروش جدا می‌دهد (`buy` و `sell`) و `updated_at` دارد ([منبع](https://alanchand.com/en/media/api)).
- **آخرین راه: ورود دستی نرخ بازار** (همان که spec گفته).
- **tgju را scrape نکن** به خاطر متن کپی‌رایت بالا.

### نکته‌های پیاده‌سازی آداپتر
- مثال JSON در راهنمای navasan ویرگول اضافه‌ی آخر دارد که JSON معتبر نیست ([منبع](https://navasan.tech/webserviceguide/)). تست آداپتر باید با پاسخ واقعی ذخیره‌شده باشد، نه با مثال راهنما.
- `value` در مثال navasan رشته است (`"11270"`) ([منبع](https://navasan.tech/webserviceguide/)). باید به عدد تبدیل شود. واحد (تومان یا ریال) برای `try` در راهنما **تأیید نشد**؛ با اولین پاسخ واقعی چک شود.
- endpoint در راهنمای navasan با `http://` آمده ([منبع](https://navasan.tech/webserviceguide/)). کار کردن با `https://` **تأیید نشد**. کلید API روی `http` بی‌رمز می‌رود؛ اول `https` را امتحان کن.
- زمان نرخ، اسم منبع، و نوع نرخ (خرید، فروش، حواله) همراه عدد ذخیره شوند.

### یک مشاهده‌ی مهم
نرخ روش ۱۴ آذر ۶٬۴۹۰ بود. نرخ فروش بازار در ۱۷ آذر حدود ۵٬۸۳۰ تومان بود ([منبع](https://alanchand.com/currencies-price/try)). اگر بازار در این سه روز زیاد عوض نشده باشد، فاصله حدود ۱۱٪ است. برای کفش Belo یعنی حدود ۱٫۳ میلیون تومان کارمزد پنهان. تاریخ‌ها یکی نیستند، پس این عدد **تأیید نشد** و فقط نشان می‌دهد این قابلیت ارزش دارد. (brief گفته «کارمزد پنهان جدا ندارد»؛ درست است که کارمزد جدا اعلام نشده، ولی سود واسطه داخل نرخ است و همین را این قابلیت نشان می‌دهد.)

---

## ۴. دسترسی به داده‌ی Trendyol

### API رسمی Trendyol
- Trendyol یک Partner API دارد: سفارش، ارسال، مرجوعی، فاکتور، ساخت و قیمت و موجودی محصول، و webhook ([منبع](https://developers.trendyol.com/)).
- کلید API از پنل **فروشنده** می‌آید: صفحه‌ی «Entegrasyon Bilgileri» زیر «Hesap Bilgilerim»، با `supplierId`، `API KEY` و `API SECRET` ([منبع](https://developers.trendyol.com/v2.0/docs/authorization)).
- نتیجه: این API برای **فروشنده‌های Trendyol** است. API عمومی برای خریدار که قیمت هر محصول را بدهد در مستندات رسمی پیدا نشد ([منبع](https://developers.trendyol.com/)). سرویس Buybox Control هست، ولی زیر API فروشنده است ([منبع](https://developers.trendyol.com/)).
- شرایط استفاده‌ی Trendyol درباره‌ی ربات و scrape پیدا نشد (**تأیید نشد**). فایل `robots.txt` آن‌ها سبد، حساب کاربری، جست‌وجو، `/fiyat-gecmisi` و بخشی از API داخلی را برای ربات‌ها بسته است ([منبع](https://www.trendyol.com/robots.txt)).

### افزونه‌ی مرورگر (Chrome Manifest V3)
- **content script** در صفحه اجرا می‌شود، DOM را می‌خواند، ولی در یک «isolated world» جدا از JavaScript صفحه است ([منبع](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)، [منبع](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts)).
- content script به متغیرهای JavaScript صفحه دسترسی ندارد، ولی DOM را می‌بیند ([منبع](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts)). پس قیمت سبد و قیمت Plus که روی صفحه برای کاربرِ واردشده نمایش داده می‌شود، قابل خواندن است. این همان مزیتی است که ADR 0001 گفته.
- **ارتباط با سرور استودیو:** در MV3، content script همان محدودیت CORS صفحه را دارد. فقط اسکریپت پس‌زمینه (service worker) دسترسی cross-origin با host permission دارد ([منبع](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts)). پس: content script داده را با `runtime.sendMessage` به service worker می‌دهد و service worker آن را به سرور استودیو می‌فرستد.
- **Local Network Access در Chrome:** از Chrome 142، درخواست صفحه‌ها به شبکه‌ی محلی اجازه می‌خواهد ([منبع](https://developer.chrome.com/blog/local-network-access)). اینکه افزونه با host permission از این اجازه معاف است، فقط در منبع غیررسمی و مستندات Edge آمده ([منبع](https://learn.microsoft.com/deployedge/ms-edge-local-network-access)). برای Chrome **تأیید نشد**؛ در ساخت افزونه امتحان شود.
- **کجای صفحه قیمت است:** بعضی scraperهای شخص ثالث می‌گویند صفحه‌ی محصول JSON-LD از نوع schema.org Product دارد، بعضی دیگر از JSON داخل HTML می‌خوانند ([منبع](https://apify.com/justfeel/trendyol-scraper.md)، [منبع](https://apify.com/studio-amba/trendyol-scraper.md)). **تأیید نشد**. ضمناً قیمت Plus و قیمت سبد احتمالاً فقط در DOM نمایش داده می‌شود، نه در JSON-LD.
- **آدرس سرور در افزونه:** IP مک با DHCP ممکن است عوض شود. مک یک اسم محلی `.local` دارد (مثل `My-Computer.local`) که در Settings > General > Sharing دیده و عوض می‌شود ([منبع](https://support.apple.com/guide/mac-help/change-computers-local-hostname-mac-mchlp2322/mac)). روی مک خودش هم می‌شود `localhost` استفاده کرد. کار کردن `.local` روی گوشی‌های Android **تأیید نشد**.

---

## ۵. بهترین روش‌های فنی

### SQLite در Node 22: `node:sqlite` یا `better-sqlite3`
- `node:sqlite` از v22.5.0 اضافه شد و از v22.13.0 بدون flag کار می‌کند ([منبع](https://nodejs.org/api/sqlite.html)).
- در مستندات Node 22 وضعیتش «Stability: 1.1 - Active development» است ([منبع](https://nodejs.org/docs/latest-v22.x/api/sqlite.html)). روی همین مک (Node v22.23.4) هنگام اجرا هشدار `ExperimentalWarning` چاپ می‌کند (تست محلی).
- `sqlite.backup()` از v22.16.0 هست ([منبع](https://nodejs.org/docs/latest-v22.x/api/sqlite.html)). روی مک کاربر در دسترس است (تست محلی، SQLite 3.53.4).
- API هنوز عوض می‌شود: در نسخه‌های جدیدتر، `DatabaseSync` اسم قدیمی و deprecated برای `Database` است ([منبع](https://nodejs.org/api/sqlite.html)).
- `better-sqlite3` پایدار است و `.backup()` دارد: «می‌توانی در حین پشتیبان‌گیری از پایگاه داده عادی استفاده کنی» ([منبع](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)). ولی بسته‌ی native است.
- **پیشنهاد:** `node:sqlite` (بدون وابستگی native). چون spec ذخیره‌سازی را پشت یک رابط تزریقی گذاشته، اگر API عوض شد فقط آداپتر تغییر می‌کند. نسخه‌ی Node را در `package.json` (`engines`) قفل کن.
- **WAL:** با `PRAGMA journal_mode=WAL` خواندن و نوشتن هم‌زمان می‌شود و این حالت ماندگار است ([منبع](https://www.sqlite.org/wal.html)). ولی WAL روی فایل‌سیستم شبکه‌ای کار نمی‌کند ([منبع](https://www.sqlite.org/wal.html)).

### پشتیبان امن در حین اجرا
- کپی فایل در وسط یک تراکنش می‌تواند نسخه‌ی خراب بسازد ([منبع](https://www.sqlite.org/howtocorrupt.html)).
- راه‌های امن روی پایگاه داده‌ی زنده: backup API، `VACUUM INTO`، و `sqlite3_rsync` ([منبع](https://www.sqlite.org/howtocorrupt.html)).
- `VACUUM INTO` یک «snapshot سازگار» می‌سازد. فایل مقصد نباید از قبل وجود داشته باشد ([منبع](https://sqlite.org/lang_vacuum.html)).
- **پیشنهاد:**
  - پایگاه داده‌ی اصلی در پوشه‌ی محلی بماند (مثلاً `~/Library/Application Support/...`)، **نه** داخل iCloud Drive. چون همگام‌سازی ابری فایل `-wal` را ممکن است جدا از فایل اصلی جابه‌جا کند و جدا کردن journal از پایگاه داده باعث خرابی می‌شود ([منبع](https://www.sqlite.org/howtocorrupt.html)). (رفتار دقیق iCloud با SQLite **تأیید نشد**.)
  - پشتیبان اول در پوشه‌ی موقت محلی ساخته شود، بعد فایل کامل به iCloud منتقل شود.
  - بعد از ساخت، `PRAGMA integrity_check` روی نسخه‌ی پشتیبان اجرا شود (پیشنهاد عمومی، منبع مستقیم در این research باز نشد).
- **زمان‌بندی:** Apple توصیه می‌کند به‌جای `cron` از `launchd` استفاده شود. کار `StartCalendarInterval` اگر مک خواب باشد، بعد از بیدار شدن اجرا می‌شود؛ ولی اگر خاموش باشد اجرا نمی‌شود ([منبع](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html)). پس سرور هم هنگام روشن شدن چک کند: اگر آخرین پشتیبان بیش از ۲۴ ساعت پیش است، همان موقع بگیرد.

### پول به‌صورت عدد صحیح
- `1989.06 * 6490` در JavaScript برابر `12908999.4` است (تست محلی). این بار درست درآمد، ولی ضرب اعشاری همیشه دقیق نیست.
- **پیشنهاد:** همه‌ی حساب با عدد صحیح:
  - قیمت مبدأ به کوروش: `198906`.
  - قیمت روش = `floor((kurus × rate + shipping × 100) / 100000) × 1000`. برای کفش Belo: `floor(1355899940 / 100000) × 1000 = 13,558,000` ✓ (تست محلی).
  - وزن به **گرم** (عدد صحیح)، نه کیلوی اعشاری. کرایه = `floor(perKg × grams / 1000)`. (رفتار رُند کرایه‌ی کسری با واسطه **تأیید نشد**.)
- `node:sqlite` عدد صحیح را به‌طور پیش‌فرض به `number` می‌خواند. اگر عدد از محدوده‌ی امن بیرون باشد خطای `ERR_OUT_OF_RANGE` می‌دهد ([منبع](https://nodejs.org/api/sqlite.html)). مبالغ تومان این پروژه خیلی کمتر از آن حد است.

### تاریخ شمسی و عدد فارسی با `Intl`
- `Intl.DateTimeFormat` گزینه‌ی `calendar: "persian"` و کلید `-u-ca-persian` را دارد ([منبع](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat)). `timeZone` هم هر اسم IANA را می‌گیرد ([منبع](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat)).
- تست محلی روی Node 22:
  - `new Intl.NumberFormat("fa-IR").format(13558000)` → `۱۳٬۵۵۸٬۰۰۰` (جداکننده‌ی `٬` یعنی U+066C).
  - `new Intl.DateTimeFormat("fa-IR-u-ca-persian", {dateStyle:"long", timeZone:"Asia/Tehran"})` برای ۵ دسامبر ۲۰۲۶ → `۱۴ آذر ۱۴۰۵`.
- **کتابخانه‌ی تاریخ شمسی لازم نیست.** فقط `timeZone: "Asia/Tehran"` را صریح بده تا «امروز» با ساعت مک عوض نشود.
- ⚠️ **ورودی:** `Number("۱۲۳")` برابر `NaN` است (تست محلی). همه‌ی ورودی‌های عددی باید ارقام فارسی (۰-۹) و عربی (٠-٩) و جداکننده‌ها (`٬` و `,`) را قبل از parse تبدیل کنند. ممیز فارسی (`٫`) هم به `.` تبدیل شود.
- روی گوشی برای فیلد عدد `inputmode="decimal"` بگذار تا صفحه‌کلید عددی بیاید (پیشنهاد عمومی، منبع در این research باز نشد).

### نکته‌های رابط راست‌به‌چپ
- `dir="rtl"` روی تگ `html` بگذار. جهت را با CSS نده، با markup بده ([منبع](https://www.w3.org/International/questions/qa-html-dir)).
- برای متنی که جهتش معلوم نیست (لینک، اسم برند لاتین، کپشن) `dir="auto"` یا `<bdi>` بگذار ([منبع](https://www.w3.org/International/questions/qa-html-dir)).
- فونت Vazirmatn مجوز SIL OFL 1.1 دارد، بسته‌ی npm `vazirmatn` دارد، و نسخه‌ی پیش‌فرضش حروف لاتین Roboto را هم دارد ([منبع](https://github.com/rastikerdar/vazirmatn)). فونت را محلی سرو کن، نه از CDN، چون ابزار باید بدون اینترنت هم باز شود.
- خروجی Excel: نسخه‌ی `xlsx` روی npm قدیمی است (0.18.5). منبع رسمی SheetJS، `cdn.sheetjs.com` است ([منبع](https://docs.sheetjs.com/docs/getting-started/installation/nodejs)).

### ورود ساده با رمز روی شبکه‌ی خانه
- ⚠️ **تضاد با spec:** spec می‌گوید «cookie امن». ولی «سایت‌های `http:` نمی‌توانند cookie با ویژگی `Secure` بسازند»؛ فقط `localhost` استثناست ([منبع](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)). گوشی با `http://192.168.x.x` وصل می‌شود. پیشوند `__Host-` هم HTTPS لازم دارد ([منبع](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)).
- **پیشنهاد:**
  - cookie با `HttpOnly`، `SameSite=Strict` و `Max-Age` سی روزه، بدون `Secure` ([منبع](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)، [منبع](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)).
  - توکن نشست در `localStorage` نباشد ([منبع](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)).
  - OWASP اول Argon2id و بعد scrypt را برای hash رمز پیشنهاد می‌کند ([منبع](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)). Node 22 در `node:crypto` تابع `scrypt` و `timingSafeEqual` دارد ولی argon2 ندارد ([منبع](https://nodejs.org/docs/latest-v22.x/api/crypto.html)). پس `crypto.scrypt` کافی است و وابستگی نمی‌خواهد.
  - چون `SameSite=Lax` درخواست GET را نمی‌بندد، هیچ کاری که داده را عوض می‌کند (مثل حذف کالا) با GET نباشد ([منبع](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)).
  - محدودیت تعداد تلاش ورود (مثلاً ۵ بار در دقیقه). (پیشنهاد عمومی.)
  - رمز روی `http` در وای‌فای بی‌رمز قابل شنود است. اگر وای‌فای خانه رمز WPA2 یا WPA3 دارد، این ریسک برای ابزار خانگی پذیرفتنی است. HTTPS محلی بعداً اضافه شود. (ارزیابی، نه منبع.)

### Telegram Bot API (فاز ۴)
- درخواست‌ها به شکل `https://api.telegram.org/bot<token>/METHOD_NAME` و فقط HTTPS هستند ([منبع](https://core.telegram.org/bots/api)).
- برای ابزار پشت NAT خانه، **long polling با `getUpdates`** مناسب است. webhook گواهی SSL و پورت باز لازم دارد. هر دو با هم کار نمی‌کنند ([منبع](https://core.telegram.org/bots/faq)، [منبع](https://core.telegram.org/bots/api)). برای فرستادن هشدار حتی polling هم لازم نیست؛ فقط برای دکمه‌ی «ساخت محتوا» لازم است.
- محدودیت: در یک چت بیش از یک پیام در ثانیه نفرست، وگرنه خطای 429 ([منبع](https://core.telegram.org/bots/faq)).
- متن پیام ۱ تا ۴۰۹۶ کاراکتر و کپشن عکس ۰ تا ۱۰۲۴ کاراکتر ([منبع](https://core.telegram.org/bots/api)). پیام هشدار با عکس باید زیر ۱۰۲۴ بماند.
- **فیلتر در ایران:** تلگرام از اردیبهشت ۱۳۹۷ (مه ۲۰۱۸) در ایران مسدود است و تا اواخر ۲۰۲۵ هم مسدود بود ([منبع](https://en.wikipedia.org/wiki/Government_censorship_of_Telegram)، [منبع](https://v1.iranintl.com/en/202511051492)). وضعیت ۲۰۲۶ **تأیید نشد**.
- **proxy در کلاینت:** کتابخانه‌ی `grammY` با `socks-proxy-agent` و گزینه‌ی `client.baseFetchConfig.agent` کار می‌کند. حتماً `timeout` برای agent بگذار ([منبع](https://grammy.dev/advanced/proxy)). پس اگر VPN کاربر یک پورت SOCKS5 محلی می‌دهد، ربات می‌تواند فقط از همان رد شود و لازم نیست کل مک پشت VPN باشد.
- پیام‌های ارسال‌نشده در جدول صف SQLite بمانند و با backoff دوباره امتحان شوند (همان که brief گفته).

---

## ۶. چیزهای دیگری که محصول را بهتر می‌کند (به ترتیب اولویت)

1. **نرخ سربه‌سر و مهلت اعتبار قیمت** (بالا گفته شد). ارزان و پرارزش. ← فاز ۱ و ۲
2. **اندازه‌ی محتوای اینستاگرام:** پست با نسبت بین 1.91:1 و 4:5 و عرض دست‌کم ۱۰۸۰ پیکسل ([منبع](https://help.instagram.com/1038071743007909/?helpref=uf_share)). Reels بین 1.91:1 و 9:16، کمینه ۳۰ فریم و ۷۲۰ پیکسل ([منبع](https://help.instagram.com/1038071743007909/?helpref=uf_share)). Meta برای Reels نسبت 9:16 را پیشنهاد می‌کند ([منبع](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media)). پس قالب‌ها: استوری و Reels ۱۰۸۰×۱۹۲۰، پست ۱۰۸۰×۱۳۵۰. ← فاز ۲
3. **تبدیل سایز:** استاندارد رسمی سایز کفش ISO 9407:2019 (Mondopoint) است که بر پایه‌ی طول و عرض پا به میلی‌متر است ([منبع](https://www.iso.org/standard/71594.html)). متن کامل پولی است. منبع عملی‌تر، جدول سایز (beden tablosu) همان کالا در Trendyol است. پیشنهاد: سایز را با **طول پا به سانتی‌متر** در CRM ذخیره کن، نه فقط عدد EU، چون عدد EU بین برندها فرق دارد (این آخری **تأیید نشد**). ← فاز ۲
4. **ذخیره‌ی سایز و طول پای هر مشتری** در CRM، برای پیشنهاد سایز در سفارش بعدی. ← فاز ۲
5. **ثبت نتیجه‌ی هر پست** (بازدید، دایرکت، سفارش) و گزارش برند و دسته، مثل Vendoo ([منبع](https://help.vendoo.co/en/articles/6260294-vendoo-business-analytics)). ← فاز ۵
6. **وزن حجمی:** از واسطه بپرس آیا برای کاپشن حجیم وزن حجمی حساب می‌کند. forwarderها معمولاً با ضریب ۱۳۹ تا ۱۶۶ (اینچ) حساب می‌کنند ([منبع](https://www.myus.com/faq/shipping-consolidation/what-is-dimensional-weight/)). استعلام کاپشن U.S. Polo که در انتظار است همین را روشن می‌کند. ← فاز ۱ (فقط سؤال، نه کد)
7. **کارمزد پرداخت** (کارت‌به‌کارت یا درگاه) به‌عنوان جزء قیمت تمام‌شده ([منبع](https://www.shopify.com/blog/landed-cost)). ← فاز ۲

---

## پیشنهاد تغییر در spec فاز ۱

1. **فرمول اقساطی:** «اقساطی = تک‌فروشی ÷ (۱ − کارمزد اقساطی)، بعد رُند رو به بالا». **دلیل:** کارمزد سرویس‌های اقساطی درصدی از مبلغ تراکنش است ([منبع](https://basalam.com/blog/salampay-inpersooon/)). با فرمول فعلی (× ۱.۱۰) پول خالص ۰.۹۹ تک‌فروشی می‌شود. اگر کارمزد واسطه‌ی اقساطی کاربر روی مبلغ تک‌فروشی حساب می‌شود، فرمول فعلی درست است؛ این را از کاربر بپرس.
2. **«cookie امن» → «cookie با `HttpOnly` و `SameSite=Strict`، بدون `Secure`».** **دلیل:** روی `http://` آی‌پی محلی، cookie با `Secure` ساخته نمی‌شود ([منبع](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)). hash رمز با `crypto.scrypt` ([منبع](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)).
3. **برچسب درصد سود:** «درصد سود روی قیمت تمام‌شده» + نمایش «حاشیه‌ی واقعی = سود ÷ قیمت فروش». **دلیل:** فرمول فعلی markup است، نه margin ([منبع](https://www.shopify.com/blog/markup-vs-margin-whats-the-difference)). (GLOSSARY هم یک خط توضیح بگیرد.)
4. **پشتیبان‌گیر:** «با `backup()` در `node:sqlite` یا `VACUUM INTO`، نه کپی فایل. پایگاه داده‌ی اصلی بیرون از iCloud Drive. زمان‌بندی با `launchd`، و پشتیبان جبرانی هنگام روشن شدن سرور اگر آخرین پشتیبان بیش از ۲۴ ساعت پیش است.» **دلیل:** کپی فایل در وسط تراکنش خراب می‌شود ([منبع](https://www.sqlite.org/howtocorrupt.html))؛ `launchd` کار جامانده‌ی زمان خاموشی را اجرا نمی‌کند ([منبع](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html)).
5. **تبدیل ارقام ورودی:** «همه‌ی فیلدهای عددی ارقام فارسی و عربی و `٬` و `٫` را می‌پذیرند.» **دلیل:** `Number("۱۲۳")` برابر `NaN` است (تست محلی) و کاربر بیشتر با گوشی فارسی تایپ می‌کند. یک تست هسته برای ورودی `۱٬۹۸۹٫۰۶` اضافه شود.
6. **وزن به گرم:** «وزن به‌صورت گرم صحیح ذخیره شود.» **دلیل:** مثل کوروش، از خطای اعشار جلوگیری می‌کند. حساب قیمت روش به‌صورت `floor((kurus × rate + shipping × 100) / 100000) × 1000` (تست محلی با کفش Belo درست درآمد).
7. **نرخ بازار:** «نرخ بازار با نوع (خرید، فروش، حواله)، منبع و زمان به‌روزرسانی ذخیره شود. کارمزد پنهان با نرخ فروش بازار. اگر نرخ بازار بیش از X ساعت قدیمی است، هشدار نارنجی.» **دلیل:** فاصله‌ی خرید و فروش لیر حدود ۳٪ است ([منبع](https://alanchand.com/currencies-price/try)) و هر دو API زمان به‌روزرسانی می‌دهند ([منبع](https://navasan.tech/webserviceguide/)، [منبع](https://alanchand.com/en/media/api)).
8. **منبع نرخ بازار در «یادداشت‌های دیگر»:** «اصلی navasan.tech (`item=try`)، پشتیبان alanchand، و ورود دستی. tgju scrape نشود.» **دلیل:** بخش ۳ همین فایل.
9. **نرخ سربه‌سر:** کنار سناریوی ارز، «نرخ روشی که سود تک‌فروشی صفر می‌شود» نمایش داده شود. **دلیل:** کاربر با یک عدد می‌فهمد چقدر جای نوسان دارد؛ حسابش از همان فرمول‌های موجود درمی‌آید.
10. **الگوی رُند قیمت فروش در تنظیمات:** «۴۹۰ و ۹۹۰» (پیش‌فرض) یا «فقط ۹۹۰». و مبلغی که رُند به سود اضافه کرده جدا نمایش داده شود. **دلیل:** اثر روانی فقط وقتی قوی است که رقم سمت چپ عوض شود ([منبع](https://ideas.repec.org/a/oup/jconrs/v32y2005i1p54-64.html)).
11. **`timeZone: "Asia/Tehran"` صریح** در «امروز» و قالب تاریخ. **دلیل:** پیش‌فرض `Intl` منطقه‌ی زمانی سیستم است ([منبع](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat))؛ اگر ساعت مک عوض شود، سن نرخ اشتباه می‌شود.
