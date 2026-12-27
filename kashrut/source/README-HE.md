# חותם

לשעבר ״כשרות־בית״ — מגרסה 1.0.4 האפליקציה נקראת **חותם**, עם לוגו חדש: מגן במסגרת זהב, סימן אישור לבן ומגן־דוד עדין על רקע ירוק עמוק. תוכן הכשרות, המדריכים וההסתייגויות נשארו כמו שהם.

אפליקציית כשרות אישית בעברית (RTL): סריקת ברקוד עם Open Food Facts, מאגר מוצרים אישי עם הכשרים, סטנדרטים אישיים, מדריכים (הפרשת חלה, טבילת כלים, בישול ישראל, חלב ישראל, תולעים, פסח, בשר וחלב, הגעלה), טיימרים, ועדכונים מ־GitHub.

- חבילה: `il.kashrutbayit.app`, גרסה 1.0.4 (`versionCode 5`), אנדרואיד 8+.
- התקנה ישירה (debug-signed), בלי חשבון, בלי פרסומות, בלי תשלום.
- **חשוב:** האפליקציה אינה גוף כשרות ואינה פסק הלכה. אין מאגר כשרות רשמי ב־API; כשרות מוצר נקבעת מהאריזה ומהרישום האישי של המשתמש, עם ציון מקור לנתוני Open Food Facts.
- מפתח Gemini אופציונלי, נשמר רק במכשיר, אין מפתח מובנה.
- עדכונים: `https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/kashrut/version.json` (APK מקודד Base64, אימות SHA-256, התקנה מעל הקיים).

## סריקת ברקוד

הסריקה נעשית בסורק נייטיב (מצלמת אנדרואיד + ZXing) ולא דרך ה־WebView, כדי לעבוד גם במכשירי Xiaomi שבהם סריקת WebView נתקעה במסך שחור. נתמכים EAN-13, EAN-8, UPC-A, UPC-E, Code 128 ו־QR, וגם פענוח ברקוד מתמונה מהגלריה. הקלדה ידנית תמיד זמינה.

**ייחוס:** ספריית ZXing core 3.5.3 (`libs/zxing-core-3.5.3.jar`), © The ZXing Authors, ברישיון Apache License 2.0 — https://github.com/zxing/zxing

## בנייה מחדש

```bash
./build.sh
```

דורש JDK 17 ו־Android SDK build-tools 34 + platform android-34 (ברירת מחדל תחת `~/workspace/tools`, ניתן לעקוף עם `JAVA_HOME` / `ANDROID_HOME`).

ה־APK נוצר ב־`build/kashrut-app.apk` ומועתק ל־`~/workspace/your_files/kashrut-app.apk`.

**שמור את `debug.keystore`** — בלעדיו עדכונים לא יותקנו מעל האפליקציה הקיימת.
