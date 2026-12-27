/* אווירא צפת — תפריט עדכני מה־PDF ששלח הלל ב־21.12.2026 (״זה העדכני״), 8 עמודים. שם/לוגו ללא שינוי. */
const MENU_VERSION=2;
const ALLERGEN_WARNING='אזהרה לאלרגנים! ייתכן שהמנות יכילו עקבות אלרגנים, אנא עדכנו את צוות המסעדה מראש במקרה של רגישות.';
const MENU_NOTES='פסטות: לספיישלים שאל את המלצר/ית · תוספת פרמזן ₪7 · משקאות קלים, אלכוהול ויין במגוון כשרויות לבדיקה אישית שלכם.';
const RESTAURANT={
  name:'אווירא',tagline:'מגוון טעמים באווירה צפתית',
  address:'רח׳ ט״ו 22, העיר העתיקה, צפת',
  phone:'077-3004019',phoneIntl:'972773004019',
  kashrut:'כשרות בד״צ צפת · מוצרי פרווה בד״צ העדה החרדית והרב לנדא · מוצרי גבינה הרב רובין',
  seats:70,
  about:'בצק בתפיחה של 24 עד 48 שעות, הנותנת את הטעמים המיוחדים של הבצק, נאפה בטאבון אבן מסורתי. הפיצה בקוטר 30/32 ס״מ. משלוחים לכל האזור, אפשרות לסגירת אירועים במקום, מגוון יינות, בירות ואלכוהול.'
};
const DEFAULT_HOURS=[
 {open:'18:00',close:'23:30',note:''},{open:'18:00',close:'23:30',note:''},
 {open:'18:00',close:'23:30',note:''},{open:'18:00',close:'23:30',note:''},
 {open:'18:00',close:'24:30',note:''},
 {open:'',close:'',note:'פעם בחודש ספיישל קבלת שבת — עקבו אחר הפרסומים'},
 {open:'20:00',close:'24:30',note:'מוצ״ש כשעה וחצי אחרי צאת השבת עד 00:30'}];
const CATEGORIES=['פיצות','לחם הבית','פסטות','סלטים','מטוגנים','קינוחים','יינות וקוקטיילים','בירות','שתייה חריפה','שתייה קלה'];
const TOPPINGS=[
 {
  "id": "parmesan",
  "name": "פרמזן",
  "price": 9
 },
 {
  "id": "balkanit-cheese",
  "name": "בלקנית",
  "price": 9
 },
 {
  "id": "goat-cheese",
  "name": "גבינת עיזים",
  "price": 9
 },
 {
  "id": "garlic-confit",
  "name": "קונפי שום",
  "price": 9
 },
 {
  "id": "cherry-tomato",
  "name": "עגבניות שרי",
  "price": 9
 },
 {
  "id": "kalamata",
  "name": "זיתי קלמטה",
  "price": 6
 },
 {
  "id": "mushrooms",
  "name": "פטריות",
  "price": 6
 },
 {
  "id": "sweet-potato",
  "name": "בטטה",
  "price": 6
 },
 {
  "id": "hot-pepper",
  "name": "פלפל חריף",
  "price": 6
 },
 {
  "id": "purple-onion",
  "name": "בצל סגול",
  "price": 6
 },
 {
  "id": "green-olive-rings",
  "name": "טבעות זיתים ירוקים",
  "price": 6
 },
 {
  "id": "alfredo",
  "name": "אלפרדו",
  "price": 9
 },
 {
  "id": "dip-pesto",
  "name": "מטבל: פסטו (מכיל אגוזים)",
  "price": 8
 },
 {
  "id": "dip-aioli-shapka",
  "name": "מטבל: איולי שפקה",
  "price": 7
 },
 {
  "id": "dip-aioli-garlic",
  "name": "מטבל: איולי שום קונפי",
  "price": 7
 },
 {
  "id": "dip-pizza",
  "name": "מטבל: מטבל פיצה",
  "price": 6
 },
 {
  "id": "dip-lemon",
  "name": "מטבל: לימון כבוש",
  "price": 6
 },
 {
  "id": "pasta-parmesan",
  "name": "תוספת פרמזן",
  "price": 7
 }
];
const DEFAULT_MENU=[
 {
  "id": "mekubelet",
  "cat": "פיצות",
  "name": "המקובלת",
  "price": 57,
  "img": "img/mekubelet.jpg",
  "desc": "רוטב עגבניות איטלקי, גבינת מוצרלה · מטבל לבחירה",
  "pizza": true,
  "pop": true
 },
 {
  "id": "tzfatit-pizza",
  "cat": "פיצות",
  "name": "צפתית",
  "price": 72,
  "img": "img/tzfatit-pizza.jpg",
  "desc": "רוטב עגבניות איטלקי, גבינת מוצרלה + צפתית, נקודות לאבנה, זיתי קלמטה, שמן זית, זעתר · מטבל לבחירה",
  "pizza": true,
  "pop": true
 },
 {
  "id": "tivonit",
  "cat": "פיצות",
  "name": "הטבעונית",
  "price": 55,
  "img": "img/tivonit.jpg",
  "desc": "רוטב עגבניות איטלקי, גבינה טבעונית · מטבל לבחירה",
  "pizza": true
 },
 {
  "id": "morocait",
  "cat": "פיצות",
  "name": "מרוקאית",
  "price": 70,
  "img": "img/morocait.jpg",
  "desc": "רוטב עגבניות, טונה, בטטה, זיתי קלמטה, בצל, חצילים ושמן זית · מטבל לבחירה",
  "pizza": true
 },
 {
  "id": "halav-dvash",
  "cat": "פיצות",
  "name": "חלב דבש",
  "price": 74,
  "img": "img/halav-dvash.jpg",
  "desc": "רוטב עגבניות איטלקי, גבינת מוצרלה, מדליוני גבינת עיזים, שקדים וסילאן · מטבל לבחירה",
  "pizza": true,
  "pop": true
 },
 {
  "id": "balkanit",
  "cat": "פיצות",
  "name": "בלקנית",
  "price": 70,
  "img": "img/balkanit.jpg",
  "desc": "רוטב עגבניות, מוצרלה, גבינה בלקנית, פלפל קלוי, חצילים. המלצה: תוספת פלפל חריף · מטבל לבחירה",
  "pizza": true
 },
 {
  "id": "napolitanit",
  "cat": "פיצות",
  "name": "נפוליטנית",
  "price": 70,
  "img": "img/napolitanit.jpg",
  "desc": "רוטב עגבניות איטלקי, מוצרלה פרסקה, פסטו (מכיל אגוזים) ושמן זית · מטבל לבחירה",
  "pizza": true,
  "pop": true
 },
 {
  "id": "polenta",
  "cat": "פיצות",
  "name": "פולנטה",
  "price": 70,
  "img": "img/polenta.jpg",
  "desc": "פולנטה תירס שמנת, מוצרלה, פטריות טריות, שמן זית · מטבל לבחירה",
  "pizza": true
 },
 {
  "id": "bianka",
  "cat": "פיצות",
  "name": "ביאנקה",
  "price": 72,
  "img": "img/bianka.jpg",
  "desc": "רוטב אלפרדו, פטריות, גבינה מוצרלה · מטבל לבחירה",
  "pizza": true
 },
 {
  "id": "pesto-pizza",
  "cat": "פיצות",
  "name": "פסטו",
  "price": 77,
  "img": "img/pesto-pizza.jpg",
  "desc": "רוטב אלפרדו, פסטו (מכיל אגוזים) וגבינת מוצרלה · מטבל לבחירה",
  "pizza": true,
  "pop": true
 },
 {
  "id": "bread-tzfatit",
  "cat": "לחם הבית",
  "name": "צפתית",
  "price": 55,
  "img": "img/bread-tzfatit.jpg",
  "desc": "לחם הבית מרוח בשמן זית, זיתי קלמטה וזעתר · לאבנה ומטבל לבחירה"
 },
 {
  "id": "bread-shum",
  "cat": "לחם הבית",
  "name": "שום קונפי",
  "price": 57,
  "img": "img/bread-shum.jpg",
  "desc": "לחם הבית מרוח בשמן זית, שום קונפי · לאבנה ומטבל לבחירה",
  "pop": true
 },
 {
  "id": "bread-shoresh",
  "cat": "לחם הבית",
  "name": "שורש",
  "price": 63,
  "img": "img/bread-shoresh.jpg",
  "desc": "לחם הבית, בטטה, בצל, חציל · לאבנה ומטבל לבחירה"
 },
 {
  "id": "bread-gvinot",
  "cat": "לחם הבית",
  "name": "גבינות",
  "price": 67,
  "img": "img/bread-gvinot.jpg",
  "desc": "גבינה בלקנית, גבינה צפתית וגבינת מוצרלה · לאבנה ומטבל לבחירה"
 },
 {
  "id": "fettuccine-pesto",
  "cat": "פסטות",
  "name": "פטוצ׳יני פסטו",
  "price": 57,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב אלפרדו, שמנת ופטריות עם פסטו (מכיל אגוזים). תוספת פרמזן ₪7.",
  "pop": true
 },
 {
  "id": "fettuccine-rose",
  "cat": "פסטות",
  "name": "פטוצ׳יני רוזה",
  "price": 55,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל ופולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "fettuccine-tomato",
  "cat": "פסטות",
  "name": "פטוצ׳יני ברוטב עגבניות",
  "price": 50,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב פולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "fettuccine-alfredo",
  "cat": "פסטות",
  "name": "פטוצ׳יני אלפרדו",
  "price": 55,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל. תוספת פרמזן ₪7."
 },
 {
  "id": "fettuccine-tuna",
  "cat": "פסטות",
  "name": "פטוצ׳יני טונה",
  "price": 55,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "פולפה עגבניות עם טונה וזיתי קלמטה. תוספת פרמזן ₪7."
 },
 {
  "id": "penne-pesto",
  "cat": "פסטות",
  "name": "פנה פסטו",
  "price": 57,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב אלפרדו, שמנת ופטריות עם פסטו (מכיל אגוזים). תוספת פרמזן ₪7."
 },
 {
  "id": "penne-rose",
  "cat": "פסטות",
  "name": "פנה רוזה",
  "price": 55,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב שמנת ופולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "penne-tomato",
  "cat": "פסטות",
  "name": "פנה ברוטב עגבניות",
  "price": 50,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב פולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "penne-alfredo",
  "cat": "פסטות",
  "name": "פנה ברוטב אלפרדו",
  "price": 55,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל. תוספת פרמזן ₪7."
 },
 {
  "id": "penne-rose2",
  "cat": "פסטות",
  "name": "פנה ברוטב רוזה",
  "price": 55,
  "img": "img/pasta-fettuccine.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל ופולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "ravioli-cheese-pesto",
  "cat": "פסטות",
  "name": "רביולי גבינות פסטו",
  "price": 57,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב אלפרדו, שמנת ופטריות עם פסטו (מכיל אגוזים). תוספת פרמזן ₪7.",
  "pop": true
 },
 {
  "id": "ravioli-cheese-rose",
  "cat": "פסטות",
  "name": "רביולי גבינות רוזה",
  "price": 55,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל ופולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "ravioli-cheese-tomato",
  "cat": "פסטות",
  "name": "רביולי גבינות ברוטב עגבניות",
  "price": 50,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב פולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "ravioli-cheese-alfredo",
  "cat": "פסטות",
  "name": "רביולי גבינות אלפרדו",
  "price": 55,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל. תוספת פרמזן ₪7."
 },
 {
  "id": "ravioli-batata-rose",
  "cat": "פסטות",
  "name": "רביולי בטטה רוזה",
  "price": 55,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל ופולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "ravioli-batata-tomato",
  "cat": "פסטות",
  "name": "רביולי בטטה ברוטב עגבניות",
  "price": 50,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב פולפה עגבניות. תוספת פרמזן ₪7."
 },
 {
  "id": "ravioli-batata-alfredo",
  "cat": "פסטות",
  "name": "רביולי בטטה אלפרדו",
  "price": 55,
  "img": "img/pasta-ravioli.jpg",
  "desc": "רוטב שמנת עם פטריות ובצל. תוספת פרמזן ₪7."
 },
 {
  "id": "salad-tzfatit",
  "cat": "סלטים",
  "name": "סלט צפתי",
  "price": 57,
  "img": "img/salad-tzfatit.jpg",
  "desc": "תערובת חסות, עגבניה, מלפפון, בצל סגול, זיתי קלמטה, גבינה בלקנית, גבינה צפתית, נגיעות של אגוזי מלך, ויניגרט, שמן זית שום.",
  "pop": true
 },
 {
  "id": "salad-tuna",
  "cat": "סלטים",
  "name": "סלט טונה",
  "price": 56,
  "img": "img/salad-plate.jpg",
  "desc": "תערובת חסות, עגבניה, מלפפון, בצל סגול, זיתי קלמטה, ויניגרט, פלפל קלוי בטאבון, טונה."
 },
 {
  "id": "salad-fresca",
  "cat": "סלטים",
  "name": "סלט פרסקה",
  "price": 57,
  "img": "img/salad-top.jpg",
  "desc": "תערובת חסות, עגבניה, מלפפון, פלפל קלוי, ויניגרט, בצל סגול, גבינת פרסקה, אגוזים, זיתי קלמטה."
 },
 {
  "id": "salad-taboon",
  "cat": "סלטים",
  "name": "סלט טאבון",
  "price": 57,
  "img": "img/salad-plate.jpg",
  "desc": "תערובת חסות, עגבניה, מלפפון, בצל סגול, ויניגרט, גבינה בלקנית, בטטה בטאבון, פלפל קלוי בטאבון."
 },
 {
  "id": "balls-6",
  "cat": "מטוגנים",
  "name": "6 כדורי תפו״א וגבינה",
  "price": 20,
  "img": "img/fried-balls.jpg",
  "desc": "",
  "pop": true
 },
 {
  "id": "balls-12",
  "cat": "מטוגנים",
  "name": "12 כדורי תפו״א וגבינה",
  "price": 35,
  "img": "img/fried-balls.jpg",
  "desc": ""
 },
 {
  "id": "chips-small",
  "cat": "מטוגנים",
  "name": "צ׳יפס קטן",
  "price": 20,
  "img": "img/fried-balls.jpg",
  "desc": ""
 },
 {
  "id": "chips-large",
  "cat": "מטוגנים",
  "name": "צ׳יפס גדול",
  "price": 35,
  "img": "img/fried-balls.jpg",
  "desc": ""
 },
 {
  "id": "chips-balkanit",
  "cat": "מטוגנים",
  "name": "צ׳יפס בלקני (תוספת גבינה בלקנית)",
  "price": 40,
  "img": "img/fried-balls.jpg",
  "desc": ""
 },
 {
  "id": "calzone-chocolate",
  "cat": "קינוחים",
  "name": "קלצונה שוקולד (3 שוקולדים לבחירה)",
  "price": 50,
  "img": "img/calzone-chocolate.jpg",
  "desc": "אבקת סוכר, שוקולד לבן / חום / קינדר / מרשמלו / פיסטוק / בייגלה / וניל עוגיות.",
  "pop": true
 },
 {
  "id": "knafeh-new",
  "cat": "קינוחים",
  "name": "כנאפה",
  "price": 40,
  "img": "img/knafeh-new.jpg",
  "desc": "גבינת ריקוטה, מוצרלה, פיסטוק ומי סוכר.",
  "pop": true
 },
 {
  "id": "wine-menu",
  "cat": "יינות וקוקטיילים",
  "name": "יינות — בקשו תפריט יין מהמלצר/ית",
  "price": 0,
  "img": "img/wine.jpg",
  "desc": "משקאות קלים, אלכוהול ויין במגוון כשרויות לבדיקה אישית שלכם.",
  "info": true
 },
 {
  "id": "cocktails-menu",
  "cat": "יינות וקוקטיילים",
  "name": "קוקטיילים — שאל את המלצר/ית",
  "price": 0,
  "img": "img/wine.jpg",
  "desc": "",
  "info": true
 },
 {
  "id": "beer-weinstephan",
  "cat": "בירות",
  "name": "ויינשטפן ויטוס - חצי ליטר",
  "price": 25,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "beer-maccabi",
  "cat": "בירות",
  "name": "מכבי 7.9 - חצי ליטר",
  "price": 20,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "beer-blanc",
  "cat": "בירות",
  "name": "בלאנק הדרים - 330 מ״ל",
  "price": 20,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "beer-heineken",
  "cat": "בירות",
  "name": "הייניקן - 330 מ״ל",
  "price": 18,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "beer-corona",
  "cat": "בירות",
  "name": "קורונה - 330 מ״ל",
  "price": 18,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "arak-30",
  "cat": "שתייה חריפה",
  "name": "ערק · 30 מ״ל",
  "price": 15,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "arak-60",
  "cat": "שתייה חריפה",
  "name": "ערק · 60 מ״ל",
  "price": 25,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "whisky-red-30",
  "cat": "שתייה חריפה",
  "name": "וויסקי רד · 30 מ״ל",
  "price": 18,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "whisky-red-60",
  "cat": "שתייה חריפה",
  "name": "וויסקי רד · 60 מ״ל",
  "price": 32,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "whisky-monkey-30",
  "cat": "שתייה חריפה",
  "name": "וויסקי מאנקי · 30 מ״ל",
  "price": 25,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "whisky-monkey-60",
  "cat": "שתייה חריפה",
  "name": "וויסקי מאנקי · 60 מ״ל",
  "price": 42,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "vodka-ruski-30",
  "cat": "שתייה חריפה",
  "name": "וודקה רוסקי · 30 מ״ל",
  "price": 17,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "vodka-ruski-60",
  "cat": "שתייה חריפה",
  "name": "וודקה רוסקי · 60 מ״ל",
  "price": 30,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "vodka-beluga-30",
  "cat": "שתייה חריפה",
  "name": "וודקה בלוגה · 30 מ״ל",
  "price": 25,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "vodka-beluga-60",
  "cat": "שתייה חריפה",
  "name": "וודקה בלוגה · 60 מ״ל",
  "price": 45,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "spirit-mixer",
  "cat": "שתייה חריפה",
  "name": "תוספות: משקה אנרגיה / לימונדה / חמוציות",
  "price": 10,
  "img": "img/wine.jpg",
  "desc": ""
 },
 {
  "id": "cola-can",
  "cat": "שתייה קלה",
  "name": "פחית קוקה קולה / זירו / ספרייט",
  "price": 11,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "cola-glass",
  "cat": "שתייה קלה",
  "name": "בקבוק זכוכית פריגת - 330 מ״ל",
  "price": 13,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "water-small",
  "cat": "שתייה קלה",
  "name": "מים מינרליים קטן",
  "price": 10,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "water-large",
  "cat": "שתייה קלה",
  "name": "מים מינרליים גדול",
  "price": 15,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "fuse-small",
  "cat": "שתייה קלה",
  "name": "פיוז טי קטן",
  "price": 13,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "fuse-large",
  "cat": "שתייה קלה",
  "name": "פיוז טי גדול",
  "price": 18,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "cola-15",
  "cat": "שתייה קלה",
  "name": "בקבוק קוקה קולה - 1.5 ליטר",
  "price": 18,
  "img": "img/table-spread.jpg",
  "desc": ""
 },
 {
  "id": "blu-can",
  "cat": "שתייה קלה",
  "name": "פחית בלו",
  "price": 10,
  "img": "img/table-spread.jpg",
  "desc": ""
 }
];
