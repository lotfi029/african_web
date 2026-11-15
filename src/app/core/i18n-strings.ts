// Ported verbatim from homeafrican-site/src/04-i18n.js — both dictionaries are
// already complete and parallel; do not retype them. The `admin` block is
// used by Session B's dashboard (plan B0) — `groups.ops` and its four menu
// keys (mail settings/templates/log, cache) were added then, since neither
// the prototype nor the FR/page-map docs had a label for the Operations
// screens; `sessions` reuses the personal-sessions screen's own menu label,
// not a new component (plan Decision 3).
export const T = {
  ar: {
    name: 'جمعية الدعوة والتعليم باللغات الأفريقية', full: 'جمعية الدعوة والتعليم باللغات الأفريقية', short: 'الدعوة والتعليم باللغات الأفريقية',
    bn: {
      title: 'المستفيدون', lede: 'قصص وآراء من استفادوا من برامج الجمعية ودوراتها.', loadMore: 'عرض المزيد', empty: 'لم تُنشر قصص المستفيدين بعد.', emptyP: 'ستظهر هنا آراء المستفيدين وقصصهم فور نشرها.', error: 'تعذّر تحميل المنشورات — حاول مرة أخرى لاحقاً.',
      readMore: 'اقرأ المزيد', images: 'الصور', files: 'الملفات', pdfDoc: 'ملف PDF', viewPdf: 'عرض', download: 'تحميل', copyLink: 'نسخ الرابط', copied: 'تم نسخ الرابط.', whatsapp: 'واتساب', share: 'مشاركة…',
      prev: 'المنشور السابق (الأحدث)', next: 'المنشور التالي (الأقدم)', all: 'كل المستفيدين', ratingOf: 'التقييم {n} من 5', imageOf: '{i} / {n}', lbPrev: 'الصورة السابقة', lbNext: 'الصورة التالية', teaserT: 'آراء المستفيدين', teaserL: 'ماذا يقول من استفاد من برامجنا.', imagesN: 'صور', pdfN: 'ملفات PDF', newTab: '(يفتح في نافذة جديدة)',
    },
    theme: { dark: 'الوضع الداكن', label: 'المظهر', light: 'فاتح', darkMode: 'داكن', system: 'تلقائي (حسب الجهاز)' },
    nav: { home: 'الرئيسية', donate: 'تبرع', library: 'المكتبة', governance: 'الحوكمة', about: 'من نحن', contact: 'تواصل معنا', gate: 'اختر لغتك', beneficiaries: 'المستفيدون', partners: 'الشركاء', admin: 'لوحة التحكم', menu: 'القائمة', skip: 'تخطَّ إلى المحتوى', store: 'المتجر', news: 'الأخبار' },
    store: { title: 'المتجر', emptyT: 'المتجر قيد الإعداد', emptyP: 'سيتوفر قريبًا', backHome: 'العودة إلى الرئيسية' },
    lib: { audios: 'الصوتيات', videos: 'المرئيات', podcasts: 'البودكاست', images: 'الصور', books: 'الكتب', files: 'الملفات' },
    gov: { 'assembly-members': 'أعضاء الجمعية العمومية', licensing: 'التراخيص', 'board-members': 'أعضاء مجلس الإدارة', 'assembly-meetings': 'اجتماعات الجمعية العمومية', 'board-meetings': 'اجتماعات مجلس الإدارة', plans: 'الخطة التشغيلية', reports: 'التقارير السنوية', policies: 'السياسات', governance: 'حوكمة', 'general-assembly': 'الجمعية العمومية', 'strategic-plans': 'الخطة الاستراتيجية', 'financial-reports': 'التقارير المالية', regulations: 'اللوائح', committees: 'اللجان' },
    govGroups: { members: 'الأعضاء', meetings: 'الاجتماعات', docs: 'الوثائق', gov: 'الحوكمة', bodies: 'الهيئات' },
    // Doc 46 F: licensing, contact and donate pages.
    lic: {
      title: 'التراخيص', lede: 'تراخيص الجمعية الرسمية ووثائقها، ورقم الترخيص المعتمد.', primaryEyebrow: 'الترخيص الأساسي', numberSr: 'رقم الترخيص:', issuer: 'جهة الإصدار', issued: 'تاريخ الإصدار', expires: 'تاريخ الانتهاء',
      viewDoc: 'عرض الوثيقة', all: 'جميع التراخيص', primary: 'أساسي', number: 'الرقم', view: 'عرض', download: 'تحميل', newWindow: '(تفتح في نافذة جديدة)', loading: '…', error: 'تعذر تحميل التراخيص.', empty: 'لا توجد تراخيص منشورة بعد.', noDoc: 'لا توجد وثيقة مرفقة', valid: 'ساري', expired: 'منتهي', statusSr: 'الحالة:',
    },
    contactPage: {
      lede: 'استفسار أو شكوى أو اقتراح — نقرأ كل رسالة ونرد عليها.', required: 'حقل مطلوب', phone: 'رقم الجوال (اختياري)', phoneHint: 'مثال: 05X XXX XXXX', type: 'نوع الرسالة', types: { enquiry: 'استفسار', complaint: 'شكوى', suggestion: 'اقتراح' },
      send: 'إرسال', sending: 'جارٍ الإرسال…', sentT: 'وصلتنا رسالتك', sentP: 'شكراً لتواصلك معنا، سنقرأ رسالتك ونرد عليك قريباً.', errReq: 'هذا الحقل مطلوب.', errPhone: 'أدخل رقم جوال صحيحاً.', errTooLong: 'الرسالة أطول من 5000 حرف.', rateLimited: 'أرسلت رسائل كثيرة، حاول بعد قليل.', failed: 'تعذر إرسال الرسالة. حاول مرة أخرى.',
      asideT: 'بيانات التواصل', licNoTo: 'عرض التراخيص', mapT: 'موقعنا على الخريطة', directions: 'احصل على الاتجاهات', sendMsg: 'أرسل رسالة', errorsT: 'يرجى تصحيح ما يلي:',
    },
    // Org structure (018): «من نحن» → «الهيكل التنظيمي».
    aboutMenu: { about: 'عن الجمعية', vision: 'الرؤية', org: 'الهيكل التنظيمي', licences: 'التراخيص' },
    orgPage: {
      title: 'الهيكل التنظيمي', lede: 'الهيكل الإداري للجمعية: كل جهة تتبعها الجهات التي ترفع إليها.', empty: 'يُنشر الهيكل التنظيمي قريبًا.',
      caption: 'الهيكل التنظيمي: كل جهة تتبعها الجهات التي ترفع إليها.', under: 'تحت {name}',
    },
    donatePage: { title: 'تبرع الآن', lede: 'ادعم برامج الجمعية بتبرعك.', howT: 'طريقة التبرع', askT: 'لأي استفسار عن التبرع', askLink: 'تواصل معنا' },
    donate: 'تبرع الآن', more: 'اقرأ المزيد', all: 'الكل', dl: 'تحميل', back: 'العودة', send: 'إرسال الرسالة', watch: 'شاهد الفيديو', view: 'عرض', viewAll: 'عرض الكل', close: 'إغلاق',
    home: {
      tag: 'جمعية أهلية غير ربحية', langSoon: 'قريبًا', statsT: 'أرقام وإحصائيات', newsT: 'آخر الأخبار', newsEmpty: 'لا توجد أخبار حالياً', newsEmptyP: 'ستُنشر أخبار الجمعية وإعلاناتها هنا فور إضافتها.',
      libT: 'المكتبة', libL: 'صوتيات ومرئيات وبودكاست وصور — بلغات القارة الأم.',
      prodT: 'مجالات عملنا', prodL: 'نعمل في مجالات متعددة لخدمة المجتمعات الأفريقية — تعرّف على كل مجال.', aboutMore: 'اقرأ المزيد عن الجمعية', aboutT: 'من نحن', featT: 'مميزات الجمعية', partT: 'شركاء النجاح', contactT: 'تواصل معنا', contactL: 'يسعدنا تواصلك. نرد على الرسائل خلال يومي عمل.',
      followT: 'تابعنا', followP: 'ابق على اطلاع بآخر الإضافات والمحتوى الجديد.', langsT: 'المكتبة متاحة بـ', langsGo: 'كل اللغات',
      facts: [['وثيقة حوكمة', 'منشورة'], ['لغة', 'في المكتبة'], ['مادة', 'في المكتبة']] as [string, string][],
      libEmpty: 'المكتبة قيد الإعداد.',
      featured: 'مادة مختارة', browseLib: 'تصفح المكتبة', statsL: 'أثر الجمعية بالأرقام', visionT: 'رؤيتنا', valuesT: 'قيمنا', aboutGo: 'تعرّف على الجمعية', visionGo: 'الرؤية كاملة', whyT: 'لماذا نحن', featL: 'جمعية مرخّصة تعمل بمنهجية واضحة وشفافية كاملة.', govGo: 'تراخيص الجمعية', allPartners: 'كل الشركاء',
    },
    aboutKinds: { goal: 'أهدافنا', mission: 'الرسالة', value: 'القيم', feature: 'مميزات الجمعية', vision: 'الرؤية' },
    workFields: { more: 'اعرف المزيد', newTab: '(يفتح في نافذة جديدة)' },
    aboutPage: {
      lede: 'جمعية أهلية غير ربحية تعنى بالدعوة الإسلامية والتعليم والتواصل الثقافي مع المجتمعات الأفريقية بلغاتها.',
      visionT: 'رؤيتنا', visionMore: 'اقرأ رؤيتنا كاملة', missionT: 'رسالتنا', goalsT: 'أهدافنا', valuesT: 'قيمنا',
      exploreT: 'تعرّف علينا أكثر', orgL: 'من يدير الجمعية وكيف تتوزع المسؤوليات.', licL: 'تراخيص الجمعية وتسجيلها الرسمي.', visionL: 'إلى أين نتجه وما الذي نسعى إليه.',
      empty: 'محتوى هذه الصفحة قيد الإعداد.',
    },
    visionPage: { lede: 'إلى أين نتجه، وما الذي نسعى إلى تحقيقه.', pillarsT: 'محاور الرؤية', empty: 'لم تُنشر الرؤية بعد.', backAbout: 'عن الجمعية' },
    chanTypes: { phone: 'هاتف', whatsapp: 'واتساب', email: 'بريد', social: 'تواصل اجتماعي', address: 'عنوان', hours: 'ساعات العمل' },
    libPage: {
      audios: { lede: 'كتب وسلاسل ودروس صوتية بلغات أفريقية — استمع مباشرة أو حمّل المادة.', empty: 'لا توجد مواد صوتية منشورة بعد.', cta: 'استمع' },
      videos: { lede: 'مقاطع ودروس مصوّرة بلغات أفريقية.', empty: 'لا توجد مقاطع منشورة بعد.', cta: 'شاهد' },
      podcasts: { lede: 'حلقات حوارية دورية عن الدعوة والتعليم باللغات الأفريقية.', empty: 'لا توجد حلقات منشورة بعد.', cta: 'استمع للحلقة' },
      images: { lede: 'صور من أنشطة الجمعية وفعالياتها وبرامجها.', empty: 'لا توجد صور منشورة بعد.', cta: 'عرض الصورة' },
      books: { lede: 'كتب ومؤلفات بلغات أفريقية — اقرأها مباشرة أو حمّلها.', empty: 'لا توجد كتب منشورة بعد.', cta: 'قراءة' },
      files: { lede: 'ملفات وأدلة وروابط مفيدة من الجمعية.', empty: 'لا توجد ملفات منشورة بعد.', cta: 'فتح' },
      author: 'تأليف', download: 'تحميل', openLink: 'فتح الرابط', pdf: 'PDF', link: 'رابط', newTab: '(يفتح في نافذة جديدة)',
      filterLang: 'اللغة', by: 'تقديم', ep: 'الحلقة', dur: 'المدة', proto: 'مشغّل توضيحي — في الموقع الفعلي يعمل الملف الحقيقي هنا.',
      latest: 'أحدث الإضافات', count: 'مادة', allLangs: 'كل اللغات', clearLang: 'إزالة تصفية اللغة',
    },
    govPage: {
      lede: 'شفافية كاملة: من يدير الجمعية، وماذا قرر، وماذا ينفّذ.', rail: 'أقسام الحوكمة', membersL: 'قائمة الأعضاء بحسب التشكيل المعتمد.', meetingsL: 'الاجتماعات المنعقدة وقراراتها ومحاضرها.', plansL: 'الخطط التشغيلية المعتمدة من مجلس الإدارة.', reportsL: 'التقارير السنوية.', docsL: 'الوثائق والملفات المعتمدة، متاحة للتحميل.',
      noMembers: 'لم تتم إضافة أعضاء بعد.', noMeetings: 'لا توجد اجتماعات منشورة بعد.', noPlans: 'لم تتم إضافة خطط تشغيلية بعد.', noReports: 'لم تتم إضافة تقارير سنوية بعد.', noDocs: 'لا توجد وثائق منشورة بعد.', noArticles: 'لا توجد مقالات حالياً — سيتم إضافة محتوى جديد قريباً.',
      attend: 'الحضور', quorum: 'النصاب', decisions: 'القرارات', minutes: 'محضر الاجتماع', meetingNo: 'الاجتماع رقم', upcoming: 'قادم', docsT: 'الوثائق والملفات', articlesT: 'المقالات', licNo: 'رقم الترخيص', dlPdf: 'تحميل PDF', year: 'السنة',
      pendingNote: 'بعض الوثائق قيد الإضافة — ستتوفر ملفاتها قريباً.',
      docCount: 'عدد الوثائق', lastUpdate: 'آخر تحديث', pdfFormat: 'صيغة PDF', searchDocs: 'ابحث في الوثائق', noMatch: 'لا توجد وثائق تطابق البحث', view: 'عرض', newWindow: '(تفتح في نافذة جديدة)',
      // W6: document cards.
      download: 'تحميل', docOne: 'وثيقة', docMany: 'وثائق', searchIn: 'ابحث في {name}…',
      // Doc 52 §1.4: the assembly hub page; §1.5: by-year grouping.
      viewAll: 'عرض الكل', latestMeetings: 'أحدث الاجتماعات', membersT: 'الأعضاء', soon: 'قريباً', hubError: 'تعذر تحميل الصفحة.', noYear: 'بدون سنة',
    },
    gatePage: { pick: 'اختر لغتك', go: 'ادخل', visit: 'زيارة الموقع', library: 'افتح مكتبتها' },
    contactF: { name: 'الاسم الكامل', email: 'البريد الإلكتروني', msg: 'الرسالة', sent: 'تم استلام رسالتك — سنتواصل معك خلال يومي عمل.', rateLimited: 'محاولات كثيرة جداً — يرجى المحاولة لاحقاً.', emailInvalid: 'يرجى إدخال بريد إلكتروني صحيح.', directEmail: 'يمكنك أيضاً التواصل مباشرة عبر:' },
    footer: {
      about: 'جمعية أهلية غير ربحية تعنى بالدعوة الإسلامية والتعليم والتواصل الثقافي مع المجتمعات الأفريقية.', gov: 'الحوكمة', rights: 'جمعية الدعوة و التعليم باللغات الافريقية – جميع الحقوق محفوظة',
      quick: 'روابط سريعة', contactT: 'تواصل معنا', langsT: 'نعلّم باللغات:', toTop: 'أعلى الصفحة',
    },
    // Doc 50 §3: member cards and profile pages.
    member: {
      profile: 'الملف الشخصي', profileOf: 'الملف الشخصي لـ {name}', since: 'منذ {year}', phone: 'الهاتف', email: 'البريد الإلكتروني',
      noBio: 'لم تُضف نبذة بعد.', contactT: 'التواصل', bodyT: 'الجهة', termT: 'بداية العضوية', error: 'تعذر تحميل بيانات العضو.', previewNote: 'معاينة — هذا العضو غير منشور بعد.',
    },
    // Doc 52 §3: partner pages.
    partners: {
      title: 'شركاء النجاح', lede: 'الجهات التي تشاركنا رسالة الدعوة والتعليم.', all: 'عرض كل الشركاء', loadMore: 'تحميل المزيد', empty: 'لا يوجد شركاء منشورون بعد.',
      error: 'تعذر تحميل الشركاء.', detailError: 'تعذر تحميل بيانات الشريك.', visit: 'زيارة موقع الشريك', prev: 'الشريك السابق', next: 'الشريك التالي', back: 'كل الشركاء',
      previewNote: 'معاينة — هذا الشريك غير منشور بعد.', opensNew: '(يفتح في نافذة جديدة)',
      // W7: the featured-partner (spotlight) home style.
      spotOf: 'شريك {i} من {n}', page: 'صفحة الشريك', pick: 'اختر شريكاً',
    },
    // Doc 50 §2: news as posts.
    news: {
      title: 'الأخبار', lede: 'أخبار الجمعية وإعلاناتها.', all: 'كل الأخبار', prev: 'الخبر السابق (الأقدم)', next: 'الخبر التالي (الأحدث)',
      empty: 'لا توجد أخبار منشورة بعد.', emptyP: 'ستُنشر أخبار الجمعية وإعلاناتها هنا فور إضافتها.', error: 'تعذر تحميل الأخبار.',
      pages: 'صفحات الأخبار', page: 'الصفحة {n}', prevPage: 'السابق', nextPage: 'التالي', previewNote: 'معاينة — هذا الخبر غير منشور بعد.',
    },
    admin: {
      wf: { fLink: 'الرابط', fLinkHint: 'رابط كامل (https://…) أو مسار داخل الموقع يبدأ بـ / مثل /ar/library/books. اتركه فارغًا لبطاقة بلا رابط.', badLink: 'الرابط يجب أن يبدأ بـ https:// أو /' },
      libDocs: { fAuthorAr: 'المؤلف (عربي)', fAuthorEn: 'المؤلف (English)', fPdf: 'الملف (PDF)', fExternal: 'أو رابط خارجي', fExternalHint: 'إن لم تُرفع ملف PDF، يفتح البطاقة هذا الرابط (https://… أو مسار يبدأ بـ /).', target: 'الوجهة', needTarget: 'ارفع ملف PDF أو أضف رابطًا قبل النشر.' },
      title: 'لوحة التحكم', loginT: 'تسجيل الدخول', loginP: 'أدخل بريدك الإلكتروني وكلمة المرور للمتابعة.', email: 'البريد الإلكتروني', pass: 'كلمة المرور', login: 'دخول', logout: 'تسجيل الخروج', role: 'مدير المحتوى', roleAdmin: 'مدير', roleEditor: 'محرر', loginError: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', loginRateLimited: 'محاولات كثيرة جداً — يرجى الانتظار قليلاً قبل المحاولة مرة أخرى.', forgotT: 'نسيت كلمة المرور؟', forgotSent: 'إذا كان البريد الإلكتروني مسجلاً لدينا، فستصلك رسالة لإعادة تعيين كلمة المرور.', resetT: 'إعادة تعيين كلمة المرور', resetDone: 'تم تغيير كلمة المرور — يمكنك الآن تسجيل الدخول.', acceptT: 'إنشاء كلمة المرور', acceptDone: 'تم إنشاء حسابك — يمكنك الآن تسجيل الدخول.', newPass: 'كلمة المرور الجديدة', currentPass: 'كلمة المرور الحالية', changePassT: 'تغيير كلمة المرور', changePassDone: 'تم تغيير كلمة المرور.', sessionsT: 'الجلسات النشطة', endSession: 'إنهاء الجلسة', endAllOther: 'إنهاء كل الجلسات الأخرى', current: 'الجلسة الحالية', lastSeen: 'آخر نشاط',
      groups: { home: 'الصفحة الرئيسية', library: 'المكتبة', gov: 'الحوكمة', other: 'صفحات أخرى', site: 'الموقع', system: 'الحسابات', ops: 'التشغيل' },
      navFilter: 'ابحث في القائمة…', navFilterClear: 'مسح البحث', navEmpty: 'لا نتائج',
      myAccount: 'حسابي', sideCollapse: 'طيّ القائمة الجانبية', sideExpand: 'توسيع القائمة الجانبية',
      // Doc 46 F4: licences, the map card, the donate note, the inbox type.
      f46: {
        licNumber: 'الرقم', issuerAr: 'جهة الإصدار (عربي)', issuerEn: 'جهة الإصدار (English)', issuedOn: 'تاريخ الإصدار', expiresOn: 'تاريخ الانتهاء', doc: 'الوثيقة (PDF أو صورة)',
        primary: 'أساسي', makePrimary: 'اجعله الأساسي', primaryDone: 'أصبح هذا الترخيص هو الأساسي.', addLicence: 'ترخيص', primaryConfirmT: 'تغيير الترخيص الأساسي؟', primaryConfirmP: 'سيظهر هذا الترخيص ورقمه في رأس صفحة التراخيص وفي تذييل الموقع بدل الترخيص الحالي.', firstPrimaryHint: 'أول ترخيص تضيفه يصبح الأساسي.', primaryLocked: 'الترخيص الأساسي لا يُحذف ولا يُلغى تعيينه؛ اجعل ترخيصاً آخر أساسياً أولاً.',
        mapT: 'الموقع على الخريطة', mapP: 'نقطة الخريطة في صفحة «تواصل معنا». تُبنى الخريطة من الأرقام فقط.', lat: 'خط العرض', lng: 'خط الطول', zoom: 'التكبير (3–19)', labelAr: 'اسم المكان (عربي)', labelEn: 'اسم المكان (English)', provider: 'مزوّد الخريطة', osm: 'OpenStreetMap', google: 'Google Maps', addMap: 'إضافة موقع', removeMap: 'إزالة الموقع', mapPreview: 'معاينة الخريطة', mapInvalid: 'أدخل خط عرض بين −90 و90، وخط طول بين −180 و180، وتكبيراً من 3 إلى 19، واسم المكان بالعربية.',
        donateAr: 'طريقة التبرع (عربي)', donateEn: 'طريقة التبرع (English)', donateT: 'طريقة التبرع', managed: 'يُدار من التراخيص', managedLink: 'تعديل من التراخيص',
        type: 'النوع', allTypes: 'كل الأنواع', complaint: 'شكوى',
      },
      // Doc 52 §3.4: the partners dashboard.
      d52p: {
        allT: 'كل الشركاء', allP: 'الترتيب هنا هو ترتيب صفحة الشركاء.', homeT: 'ترتيب الصفحة الرئيسية', homeP: 'الشركاء المعروضون في الصفحة الرئيسية فقط، بترتيب ظهورهم.', cutoff: 'يظهر أول {n} فقط',
        settingsT: 'إعدادات القسم', settingsP: 'عدد الشركاء في الصفحة الرئيسية وشكل عرضهم، ومقدمة صفحة الشركاء.', settingsReadOnly: 'يعدّلها المدير فقط.', limit: 'عدد الشركاء في الصفحة الرئيسية (1–24)', style: 'شكل العرض', styleLogos: 'شعارات', styleCards: 'بطاقات', styleSpotlight: 'شريك مميز يتبدل', styleSpotlightHint: 'الأنسب لـ 3–8 شركاء',
        introAr: 'مقدمة صفحة الشركاء (عربي)', introEn: 'مقدمة صفحة الشركاء (English)', colSlug: 'المعرّف', colHome: 'الرئيسية', colPage: 'صفحة الشركاء', onHome: 'إظهار في الرئيسية', offHome: 'إخفاء من الرئيسية', onPage: 'إظهار في صفحة الشركاء', offPage: 'إخفاء من صفحة الشركاء',
        grpBasic: 'أساسي', grpBrief: 'النبذة', grpBody: 'الوصف', grpShow: 'الظهور', fSlug: 'المعرّف في الرابط', slugHint: 'يُنشأ تلقائياً من الاسم الإنجليزي.', fBodyAr: 'الوصف (عربي)', fBodyEn: 'الوصف (English)', fShowOnHome: 'يظهر في الصفحة الرئيسية', fShowOnPage: 'يظهر في صفحة الشركاء',
        needLogo: 'أضف شعاراً أولاً — الشعار مطلوب لعرض الشريك في الصفحة الرئيسية.', badUrl: 'يجب أن يبدأ الرابط بـ http:// أو https://', badSlug: 'المعرّف: أحرف إنجليزية صغيرة وأرقام، تفصل بينها شرطة واحدة.', up: 'أعلى', down: 'أسفل', noneOnHome: 'لا يوجد شركاء معروضون في الصفحة الرئيسية.', orderSaved: 'تم حفظ الترتيب.',
      },
      // Doc 52 §1.6: the General Assembly hub screen.
      d52: {
        hubP: 'صفحة الجمعية العمومية: المقدمة وصورة الغلاف والوصف. الأعضاء والاجتماعات تُدار من شاشاتها.', fIntroAr: 'المقدمة (عربي)', fIntroEn: 'المقدمة (English)', fCover: 'صورة الغلاف', fDescAr: 'الوصف المختصر (عربي)', fDescEn: 'الوصف المختصر (English)',
        manageMembers: 'إدارة الأعضاء', manageMeetings: 'إدارة الاجتماعات', unpublishedHint: 'الصفحة غير منشورة — انشرها أولاً لفتحها.', notFound: 'لم يُعثر على الجمعية العمومية.', showAllBodies: 'عرض كل الهيئات', grpBasic: 'أساسي', grpPage: 'الصفحة',
      },
      // Org structure (018): the positions tree screen and the member's position field.
      org: {
        note: 'يظهر الهيكل في صفحة «من نحن ← الهيكل التنظيمي». يُربط أعضاء الجمعية العمومية ومجلس الإدارة بمناصبهم من شاشة «الأعضاء».',
        addRoot: 'منصب في أعلى الهيكل', addChild: 'إضافة تابع', addChildTo: 'إضافة منصب تابع لـ «{name}»', edit: 'تعديل', up: 'نقل لأعلى', down: 'نقل لأسفل', del: 'حذف',
        tree: 'المناصب', preview: 'معاينة', previewNote: 'كما ستظهر في الموقع (المناصب الظاهرة فقط).', previewEmpty: 'لا توجد مناصب ظاهرة بعد.', empty: 'لا توجد مناصب بعد.',
        holders: 'الأعضاء: {n}', hidden: 'مخفي', inUse: 'لا يمكن حذف «{name}» قبل إزالة ما يرتبط به:', usageMember: 'عضو', usagePosition: 'منصب تابع',
        depthLimit: 'وصل هذا الفرع إلى الحد الأقصى (خمسة مستويات).', tooDeep: 'الهيكل خمسة مستويات على الأكثر.',
        fName: 'الاسم (عربي)', fNameEn: 'الاسم (إنجليزي)', fParent: 'يرفع إلى', parentHint: 'اتركه «— أعلى الهيكل —» لمنصب في الأعلى. خمسة مستويات على الأكثر.', top: '— أعلى الهيكل —',
        fTone: 'لون المربع', tones: { auto: 'تلقائي (حسب المستوى)', neutral: 'رمادي', sky: 'أزرق', green: 'أخضر', brand: 'لون الجمعية' },
        fShowHolders: 'إظهار أسماء شاغلي المنصب', fPosition: 'المنصب في الهيكل التنظيمي', positionHint: 'يظهر اسم العضو تحت هذا المنصب في صفحة «الهيكل التنظيمي».', none: '— بلا منصب —',
      },
      menu: { overview: 'نظرة عامة', licences: 'التراخيص', hero: 'الترويسة والفيديو', stats: 'أرقام وإحصائيات', news: 'آخر الأخبار', beneficiaries: 'المستفيدون', products: 'مجالات عملنا', about: 'من نحن', books: 'الكتب', files: 'الملفات', features: 'مميزات الجمعية', partners: 'شركاء النجاح', contact: 'تواصل معنا', audios: 'الصوتيات', videos: 'المرئيات', podcasts: 'البودكاست', images: 'الصور', members: 'الأعضاء', orgChart: 'الهيكل التنظيمي', meetings: 'الاجتماعات', plans: 'الخطة التشغيلية', reports: 'التقارير السنوية', govdocs: 'حوكمة', allDocs: 'كل الوثائق', assembly: 'الجمعية العمومية', strategicPlans: 'الخطة الاستراتيجية', financialReports: 'التقارير المالية', policies: 'السياسات', regulations: 'اللوائح', committees: 'اللجان', gate: 'اختر لغتك', media: 'مكتبة الملفات', submissions: 'الرسائل والتبرعات', settings: 'الإعدادات', audit: 'سجل التغييرات', editors: 'المستخدمون', mailSettings: 'إعدادات البريد', mailTemplates: 'قوالب البريد', mailLog: 'سجل البريد', sessions: 'الجلسات', cache: 'الذاكرة المؤقتة' },
      add: 'إضافة', save: 'حفظ', cancel: 'إلغاء', edit: 'تعديل', del: 'حذف', pub: 'منشور', draft: 'مسودة', preview: 'معاينة الموقع', open: 'فتح الصفحة',
      saved: 'تم الحفظ — التغيير ظاهر في الموقع الآن.', deleted: 'تم الحذف.',
      pubDone: 'نُشر', unpubDone: 'أُعيد إلى المسودة', undo: 'تراجع',
      fTitleAr: 'العنوان (عربي)', fTitleEn: 'العنوان (English)', fSumAr: 'الوصف (عربي)', fSumEn: 'الوصف (English)', fBodyAr: 'المحتوى (عربي)', fBodyEn: 'المحتوى (English)', fDate: 'التاريخ', fKind: 'النوع', fBody: 'الهيئة', fYt: 'معرّف YouTube', fThumb: 'الصورة', fName: 'الاسم', fLogo: 'الشعار', fPhoto: 'الصورة الشخصية', fBrief: 'نبذة', fUrl: 'الرابط', fYear: 'السنة', fEmail: 'البريد', fValue: 'القيمة', fLabel: 'التسمية', fFile: 'الملف', fAlt: 'النص البديل', fIcon: 'الأيقونة', fRole: 'الدور', fPassword: 'كلمة المرور', excerptHint: 'يظهر في بطاقة الخبر (يُقترح 200 حرف أو أقل).', cardPreview: 'معاينة البطاقة', coverToPublish: 'أضف صورة غلاف قبل النشر.', coverHint: 'مطلوبة للنشر — تظهر على بطاقة الخبر وفي صفحته.',
      // Doc 50 §6: users — create with a password or an invite.
      u: {
        add: 'مستخدم', newT: 'مستخدم جديد', accessT: 'طريقة الدخول', modePassword: 'تعيين كلمة مرور الآن', modeInvite: 'إرسال دعوة بالبريد', inviteHint: 'يضع المستخدم كلمة مروره بنفسه من رابط الدعوة.',
        generate: 'توليد', show: 'إظهار', hide: 'إخفاء', generatedNote: 'انسخ كلمة المرور الآن وسلّمها للمستخدم — لن تظهر مرة أخرى.', copy: 'نسخ', copied: 'تم النسخ.',
        mustChange: 'إلزام المستخدم بتغيير كلمة المرور عند أول دخول', notify: 'إرسال بريد إشعار بإنشاء الحساب', notifyHint: 'لا يتضمن البريد كلمة المرور.',
        rules: { length: 'عشرة أحرف على الأقل', repeated_char: 'ليست حرفًا واحدًا مكررًا', contains_identity: 'لا تتضمن الاسم أو البريد', common: 'ليست كلمة مرور شائعة ولا اسم الموقع' },
        created: 'تم إنشاء الحساب.', inviteSent: 'أُرسلت الدعوة.', emailTaken: 'البريد مستخدم مسبقًا.',
        setPassT: 'تعيين كلمة مرور جديدة (اختياري)', revokeAll: 'تسجيل الخروج من جميع الأجهزة', selfPassHint: 'لتغيير كلمة مرورك استخدم صفحة الحساب:', selfPassLink: 'تغيير كلمة المرور', passSet: 'تم تعيين كلمة المرور.',
        lock: 'قفل الحساب', unlock: 'فتح الحساب', lockT: 'قفل الحساب؟', lockP: 'لن يتمكن المستخدم من الدخول حتى يُفتح حسابه، وتُنهى جلساته.', unlockT: 'فتح الحساب؟', unlockP: 'سيتمكن المستخدم من الدخول مجددًا.',
        locked: 'تم قفل الحساب.', unlocked: 'تم فتح الحساب.', pending: 'دعوة معلّقة', resend: 'إعادة إرسال الدعوة', resent: 'أُعيد إرسال الدعوة.', mustChangeBanner: 'يجب تغيير كلمة المرور قبل المتابعة.', status: 'الحالة',
      },
      mGrpBasic: 'البيانات الأساسية', mPreviewProfile: 'معاينة الملف', mNoPhoto: 'بلا صورة', mNoBio: 'بلا نبذة', mGrpBrief: 'النبذة', mGrpProfile: 'الوصف', mGrpContact: 'التواصل (اختياري)', fJobAr: 'المسمى الوظيفي (عربي)', fJobEn: 'المسمى الوظيفي (English)', fJob: 'المسمى الوظيفي',
      briefHint: 'تظهر على بطاقة العضو.', fProfileAr: 'الوصف (عربي)', fProfileEn: 'الوصف (English)', fPhone: 'الهاتف',
      contactWarn: 'سيظهر للعامة على صفحة العضو.', badPhone: 'رقم هاتف غير صالح — أرقام ومسافات و + ( ) - فقط، من 6 إلى 30 خانة.', badEmail: 'بريد إلكتروني غير صالح.', viewPage: 'عرض الصفحة',
      iconSearch: 'ابحث عن أيقونة…', iconNone: 'بدون أيقونة (أيقونة النوع)', iconSuggested: 'تم اقتراح الأيقونة من الرابط', footerPreview: 'معاينة التذييل', footerPreviewP: 'القنوات المنشورة كما ستظهر في تذييل الموقع، مع القناة التي تحررها.',
      valPhone: 'الرقم (دولي +…)', valWhatsapp: 'رقم واتساب (دولي +…)', valEmail: 'البريد الإلكتروني', valSocial: 'اسم الحساب', valAddress: 'العنوان', valHours: 'ساعات العمل', urlSocial: 'رابط الحساب',
      chPhone: 'رقم غير صالح — أرقام ومسافات و + ( ) - فقط.', chWhatsapp: 'رقم واتساب بالصيغة الدولية: + ثم رمز الدولة.', chEmail: 'بريد إلكتروني غير صالح.', chUrl: 'رابط https:// صالح مطلوب لحساب التواصل.',
      fRoleAr: 'الصفة (عربي)', fRoleEn: 'الصفة (English)', fNo: 'رقم الاجتماع', fPlaceAr: 'المكان (عربي)', fPlaceEn: 'المكان (English)', fAttend: 'عدد الحاضرين', fTotal: 'إجمالي الأعضاء', fDecAr: 'القرارات (عربي)', fDecEn: 'القرارات (English)', fMinutes: 'محضر الاجتماع (PDF)', fPrice: 'قيمة المساهمة (ر.س)', fCode: 'رمز اللغة', fNative: 'الاسم بلغته', fDir: 'اتجاه الكتابة',
      fLang: 'اللغة', fCover: 'صورة الغلاف', fVideoCover: 'صورة مصغّرة للفيديو', fVideoCoverHint: 'تُجلب تلقائيًا من يوتيوب عند حفظ رابط جديد، ويمكنك استبدالها بصورة من مكتبة الملفات.', fetchYoutubeThumb: 'جلب الصورة من يوتيوب', fDur: 'المدة', fByAr: 'تقديم / إلقاء (عربي)', fByEn: 'تقديم / إلقاء (English)', fSeriesAr: 'اسم السلسلة (عربي)', fSeriesEn: 'اسم السلسلة (English)', fEp: 'رقم الحلقة', fAudio: 'الملف الصوتي', fNative2: 'العنوان بلغته', fImage: 'الصورة', fYear2: 'السنة', fVersion: 'الإصدار', fEffective: 'تاريخ السريان', fCategory: 'الفئة', fSlug: 'المعرّف', fTerm: 'بداية الفترة', fSourceUrl: 'رابط المصدر', fEmbedNote: 'يُحدَّد نوع المصدر تلقائياً من الرابط.', fPersonNameAr: 'اسم المستفيد (عربي)', fPersonNameEn: 'اسم المستفيد (English)', fPersonRoleAr: 'الصفة (عربي)', fPersonRoleEn: 'الصفة (English)', fPersonRoleHint: 'مثال: «خريج دورة الهوسا»', fCountryAr: 'الدولة (عربي)', fCountryEn: 'الدولة (English)', fProgrammeAr: 'البرنامج أو الدورة (عربي)', fProgrammeEn: 'البرنامج أو الدورة (English)', fRating: 'التقييم', fContentLang: 'اللغة المرتبطة', fFeatured: 'اعرضه في الصفحة الرئيسية', fMainCard: 'مميّز — البطاقة الرئيسية', fMainCardHint: 'يظهر كبطاقة كبيرة في قسمه بالصفحة الرئيسية. إن مُيّز أكثر من عنصر يُعرض الأحدث.', fExcerptHint: 'اتركه فارغًا لاستخدام بداية النص', fPostBodyAr: 'نص المنشور (عربي)', fPostBodyEn: 'نص المنشور (English)', fSlugHint: 'أحرف لاتينية صغيرة وأرقام وشرطات فقط', attT: 'الصور والملفات', attSaveFirst: 'احفظ المنشور أولًا ثم أضف الصور والملفات', attAdd: 'إضافة صور أو ملفات PDF', attCapAr: 'التعليق (عربي)', attCapEn: 'التعليق (English)', attRemoveT: 'إزالة هذا المرفق؟', attRemoveP: 'يُزال من المنشور فقط، ويبقى الملف في مكتبة الوسائط.', attEmpty: 'لا توجد مرفقات بعد.', fCtaUrlAr: 'رابط الزر (عربي)', fCtaUrlEn: 'رابط الزر (English)', fHttpsHint: 'يجب أن يبدأ بـ https://', fNameAr: 'الاسم (عربي)', fNameEn: 'الاسم (English)', fLabelAr: 'التسمية (عربي)', fLabelEn: 'التسمية (English)', fBriefAr: 'نبذة (عربي)', fBriefEn: 'نبذة (English)',
      // Doc 46 C3: PDF previews, missing files, refresh cover.
      media46: { previewFailed: 'تعذّر إنشاء معاينة الملف، لكن الملف نفسه رُفع.', uploaded: 'تم رفع الملف، وهو مظلَّل في المكتبة.', alreadyInLibrary: 'هذا الملف موجود مسبقًا في المكتبة، ولم يُضف مرة ثانية. ظلّلناه لك.', makePreviews: 'إنشاء المعاينات الناقصة', makingPreviews: 'جارٍ إنشاء المعاينات', previewsDone: 'اكتملت المعاينات.', previewsFailed: 'تعذّر إنشاء معاينة هذه الملفات:', allFiles: 'كل الملفات', missingFiles: 'ملفات مفقودة', fileMissing: 'الملف مفقود', usedIn: 'مستخدم في', unused: 'غير مستخدم', refreshCover: 'تحديث الغلاف من المصدر', coverRefreshed: 'تم تحديث الغلاف.', refreshHint: 'يجلب الغلاف من يوتيوب أو ساوندكلاود أو سبوتيفاي من جديد.' },
      mediaP: 'كل الملفات المرفوعة في مكان واحد. النص البديل مطلوب للصور.', upload: 'رفع ملف', dropImg: 'اسحب صورة أو ملف PDF هنا، أو اضغط للاختيار', dropHint: 'صور حتى 5 م.ب · PDF حتى 10 م.ب', altReq: 'النص البديل بالعربية مطلوب للصور.', kindImage: 'صورة', kindPdf: 'PDF', altMissing: 'بلا نص بديل', priceHint: 'أدخل رقماً فقط، مثال: 199', view: 'عرض', pick: 'اختر ملفاً', pickT: 'اختيار ملف', none: 'بدون', remove: 'إزالة', replace: 'استبدال', inUse: 'مستخدم', cantDelete: 'لا يمكن الحذف — الملف مستخدم في:', items: 'عنصر', svgReject: 'ملفات SVG غير مسموحة.', tooBig: 'حجم الملف أكبر من المسموح.', tooManyPx: 'أبعاد الصورة كبيرة جداً (الحد الأقصى 24 ميغابكسل، مثل 6000×4000) — صغّرها ثم أعد الرفع.', badType: 'نوع الملف غير مسموح.', noThumb: 'لا يمكن النشر بدون صورة.', attsT: 'المرفقات', addAtt: 'إضافة مرفق', noAtts: 'لا توجد مرفقات.', caption: 'الوصف',
      mdBold: 'عريض', mdItalic: 'مائل', mdH2: 'عنوان', mdList: 'قائمة', mdNum: 'ترقيم', mdLink: 'رابط', mdPreview: 'معاينة', mdChars: 'حرف', mdNote: 'يُكتب المحتوى بصيغة Markdown.',
      pdplWarn: 'بيانات شخصية ستُنشر للعامة — تأكّد من الموافقة قبل النشر.', recent: 'آخر التعديلات', noActivity: 'لا توجد تعديلات بعد.',
      note: 'شاشة لكل صفحة وقسم في الموقع. اختر القسم من القائمة الجانبية، أو من الخريطة أدناه.', sample: 'محتوى نموذجي — أضف مواد الجمعية الحقيقية من هنا.',
      handled: 'تمت المعالجة', markHandled: 'وضع علامة معالج', nothing: 'لا توجد عناصر بعد.', newT: 'إضافة عنصر', editT: 'تعديل عنصر', req: 'هذا الحقل مطلوب.',
      confirmT: 'تأكيد الحذف', confirmP: 'سيُحذف هذا العنصر نهائياً.', yes: 'نعم، احذف', cantDeleteSelf: 'لا يمكنك حذف حسابك.', cantDemoteSelf: 'لا يمكنك تغيير صلاحيتك.', lastAdminErr: 'يجب أن يبقى مشرف واحد على الأقل.', emailDup: 'هذا البريد مستخدم بالفعل.', lockedBadge: 'مقفَل', unlockBtn: 'إلغاء القفل',
      discardT: 'تجاهل التغييرات؟', discard: 'تجاهل', keepEditing: 'متابعة التعديل',
      pageOf: 'صفحة', sectionOf: 'قسم في الرئيسية', manages: 'يدير', count: 'العدد', moveUp: 'نقل لأعلى', moveDown: 'نقل لأسفل',
      search: 'بحث', searchPh: 'ابحث…', truncatedNote: 'يعرض أول {shown} من إجمالي {total} — البحث والتصفية يشملان العناصر المحمّلة فقط.', reorderDisabledHint: 'الترتيب معطّل أثناء البحث أو التصفية — امسح البحث لإعادة الترتيب.',
      revert: 'تراجع عن التغييرات', invalidField: 'يرجى مراجعة هذا الحقل.',
      tooLong: 'الحد الأقصى {max} حرفًا (الحالي {n}).', tooLongServer: 'الحد الأقصى {max} حرفًا.', unknownKeys: 'رفض الخادم حقولًا لا يعرفها: {keys}. قد تكون نسخة الخادم أقدم من لوحة التحكم — أبلغ المسؤول التقني.', invalidNamed: 'قيمة غير مقبولة في الحقل «{name}».', apiVersion: 'إصدار الخادم',
      handledFilter: 'الحالة', all: 'الكل', kindFilter: 'النوع', totalOf: 'من إجمالي', downloads: 'مرات التحميل', resolve: 'تحديد نوع المصدر', broken: 'روابط معطّلة', checkBroken: 'فحص الروابط',
      mailEnabled: 'تفعيل إرسال البريد', mailDriver: 'الطريقة', mailHost: 'الخادم', mailPort: 'المنفذ', mailEncryption: 'التشفير', mailUsername: 'اسم المستخدم', mailPasswordSet: 'كلمة المرور محفوظة', mailFromNameAr: 'اسم المرسل (عربي)', mailFromNameEn: 'اسم المرسل (English)', mailFromEmail: 'بريد المرسل', mailReplyTo: 'الرد على', mailNotify: 'بريد التنبيهات', testMail: 'إرسال بريد تجريبي', testMailTo: 'أرسل إلى', lastTest: 'آخر اختبار', mailKey: 'المعرّف', mailSubjectAr: 'الموضوع (عربي)', mailSubjectEn: 'الموضوع (English)', mailVars: 'المتغيرات المتاحة', mailEnabledCol: 'مفعّل', mailLogTo: 'إلى', mailLogStatus: 'الحالة', mailLogAttempts: 'المحاولات', mailLogRetry: 'إعادة المحاولة', cacheClearTag: 'إفراغ فئة', cacheClearAll: 'إفراغ الكل', cacheEntries: 'عنصر مخزّن', cacheBytes: 'الحجم التقريبي',
      confirmClearAllT: 'تأكيد الإفراغ الكامل', confirmClearAllP: 'سيتم إفراغ كل الذاكرة المؤقتة لكل الفئات.',
      inviteT: 'دعوة مستخدم', invited: 'تم إرسال الدعوة.', fEntity: 'النوع', fActor: 'المستخدم', entityFilter: 'تصفية حسب النوع', actorFilter: 'تصفية حسب المستخدم', confirmEraseT: 'تأكيد الحذف النهائي', confirmEraseP: 'سيُحذف هذا العنصر نهائياً بلا رجعة (حذف بيانات شخصي).', donation: 'تبرع', message: 'رسالة',
    },
    notFound: 'الصفحة غير موجودة',
  },
  en: {
    name: "Association for Da'wah and Education in African Languages", full: "Association for Da'wah and Education in African Languages", short: "Da'wah and Education in African Languages",
    bn: {
      title: 'Beneficiaries', lede: 'Stories and feedback from the people our programmes and courses serve.', loadMore: 'Load more', empty: 'No beneficiary stories published yet.', emptyP: 'Stories and feedback from our beneficiaries will appear here once published.', error: "Couldn't load the posts — please try again later.",
      readMore: 'Read more', images: 'Images', files: 'Files', pdfDoc: 'PDF document', viewPdf: 'View', download: 'Download', copyLink: 'Copy link', copied: 'Link copied.', whatsapp: 'WhatsApp', share: 'Share…',
      prev: 'Previous post (newer)', next: 'Next post (older)', all: 'All beneficiaries', ratingOf: 'Rated {n} out of 5', imageOf: '{i} / {n}', lbPrev: 'Previous image', lbNext: 'Next image', teaserT: 'What our beneficiaries say', teaserL: 'Feedback from the people our programmes serve.', imagesN: 'images', pdfN: 'PDFs', newTab: '(opens in a new tab)',
    },
    theme: { dark: 'Dark mode', label: 'Theme', light: 'Light', darkMode: 'Dark', system: 'Automatic (device)' },
    nav: { home: 'Home', donate: 'Donate', library: 'Library', governance: 'Governance', about: 'About us', contact: 'Contact', gate: 'Choose your language', beneficiaries: 'Beneficiaries', partners: 'Partners', admin: 'Admin', menu: 'Menu', skip: 'Skip to content', store: 'Store', news: 'News' },
    store: { title: 'Store', emptyT: 'The store is being prepared', emptyP: 'Coming soon', backHome: 'Back to home' },
    lib: { audios: 'Audio', videos: 'Video', podcasts: 'Podcast', images: 'Photos', books: 'Books', files: 'Files' },
    gov: { 'assembly-members': 'General assembly members', licensing: 'Licences', 'board-members': 'Board members', 'assembly-meetings': 'General assembly meetings', 'board-meetings': 'Board meetings', plans: 'Operating plan', reports: 'Annual reports', policies: 'Policies', governance: 'Governance', 'general-assembly': 'General assembly', 'strategic-plans': 'Strategic plan', 'financial-reports': 'Financial reports', regulations: 'Regulations', committees: 'Committees' },
    govGroups: { members: 'Members', meetings: 'Meetings', docs: 'Documents', gov: 'Governance', bodies: 'Governing bodies' },
    // Doc 46 F: licensing, contact and donate pages.
    lic: {
      title: 'Licences', lede: "The association's official licences and their documents, and its registered licence number.", primaryEyebrow: 'Primary licence', numberSr: 'Licence number:', issuer: 'Issued by', issued: 'Issued on', expires: 'Expires on',
      viewDoc: 'View document', all: 'All licences', primary: 'Primary', number: 'Number', view: 'View', download: 'Download', newWindow: '(opens in a new window)', loading: '…', error: "Couldn't load the licences.", empty: 'No licences published yet.', noDoc: 'No document attached', valid: 'Valid', expired: 'Expired', statusSr: 'Status:',
    },
    contactPage: {
      lede: 'An enquiry, a complaint or a suggestion — we read every message and reply.', required: 'required field', phone: 'Mobile (optional)', phoneHint: 'e.g. 05X XXX XXXX', type: 'Message type', types: { enquiry: 'Enquiry', complaint: 'Complaint', suggestion: 'Suggestion' },
      send: 'Send', sending: 'Sending…', sentT: 'We got your message', sentP: 'Thank you for writing to us; we will read your message and reply soon.', errReq: 'This field is required.', errPhone: 'Enter a valid mobile number.', errTooLong: 'The message is longer than 5000 characters.', rateLimited: 'You have sent too many messages; please try again shortly.', failed: "Couldn't send the message. Please try again.",
      asideT: 'Contact details', licNoTo: 'view licences', mapT: 'Our location on the map', directions: 'Get directions', sendMsg: 'Send a message', errorsT: 'Please correct the following:',
    },
    // Org structure (018): About → Organisational structure.
    aboutMenu: { about: 'About the association', vision: 'Vision', org: 'Organisational structure', licences: 'Licences' },
    orgPage: {
      title: 'Organisational structure', lede: "The association's structure: each body is followed by the bodies that report to it.", empty: 'The organisational structure will be published soon.',
      caption: 'Organisation chart: each body is followed by the bodies that report to it.', under: 'Under {name}',
    },
    donatePage: { title: 'Donate', lede: "Support the association's programs with your donation.", howT: 'How to donate', askT: 'Any question about donating', askLink: 'Contact us' },
    donate: 'Donate', more: 'Read more', all: 'All', dl: 'Download', back: 'Back', send: 'Send message', watch: 'Watch the video', view: 'View', viewAll: 'View all', close: 'Close',
    home: {
      tag: 'Non-profit association', langSoon: 'Coming soon', statsT: 'Numbers & statistics', newsT: 'Latest news', newsEmpty: 'No news available', newsEmptyP: 'Association news and announcements will appear here as soon as they are added.',
      libT: 'The library', libL: 'Audio, video, podcast and photos — in the mother tongues of the continent.',
      prodT: 'Our work fields', prodL: 'We work across several fields serving African communities — explore each one.', aboutMore: 'Read more about us', aboutT: 'About us', featT: 'Association features', partT: 'Success partners', contactT: 'Contact us', contactL: "We'd love to hear from you. We reply within two working days.",
      followT: 'Follow us', followP: 'Stay up to date with the latest additions and new content.', langsT: 'The library is available in', langsGo: 'All languages',
      facts: [['governance documents', 'published'], ['languages', 'in the library'], ['items', 'in the library']] as [string, string][],
      libEmpty: 'The library is being prepared.',
      featured: 'Featured', browseLib: 'Browse the library', statsL: 'Our impact in numbers', visionT: 'Our vision', valuesT: 'Our values', aboutGo: 'About the association', visionGo: 'Full vision', whyT: 'Why us', featL: 'A licensed association with a clear method and full transparency.', govGo: 'Our licences', allPartners: 'All partners',
    },
    aboutKinds: { goal: 'Our goals', mission: 'Mission', value: 'Values', feature: 'Association features', vision: 'Vision' },
    workFields: { more: 'Learn more', newTab: '(opens in a new tab)' },
    aboutPage: {
      lede: "A non-profit association dedicated to Islamic da'wah, education and cultural exchange with African communities in their own languages.",
      visionT: 'Our vision', visionMore: 'Read our full vision', missionT: 'Our mission', goalsT: 'Our goals', valuesT: 'Our values',
      exploreT: 'Get to know us', orgL: 'Who runs the association and how responsibilities are shared.', licL: "The association's licences and official registration.", visionL: 'Where we are heading and what we strive for.',
      empty: 'This page is being prepared.',
    },
    visionPage: { lede: 'Where we are heading, and what we strive to achieve.', pillarsT: 'Pillars of our vision', empty: 'The vision has not been published yet.', backAbout: 'About us' },
    chanTypes: { phone: 'Phone', whatsapp: 'WhatsApp', email: 'Email', social: 'Social', address: 'Address', hours: 'Opening hours' },
    libPage: {
      audios: { lede: 'Audiobooks, series and lessons in African languages — listen now or download.', empty: 'No audio published yet.', cta: 'Listen' },
      videos: { lede: 'Videos and filmed lessons in African languages.', empty: 'No videos published yet.', cta: 'Watch' },
      podcasts: { lede: "A regular conversation series on da'wah and education in African languages.", empty: 'No episodes published yet.', cta: 'Play episode' },
      images: { lede: "Photos from the association's activities, events and programs.", empty: 'No photos published yet.', cta: 'View photo' },
      books: { lede: 'Books and writings in African languages — read online or download.', empty: 'No books published yet.', cta: 'Read' },
      files: { lede: 'Useful files, guides and links from the association.', empty: 'No files published yet.', cta: 'Open' },
      author: 'By', download: 'Download', openLink: 'Open link', pdf: 'PDF', link: 'Link', newTab: '(opens in a new tab)',
      filterLang: 'Language', by: 'By', ep: 'Episode', dur: 'Duration', proto: 'Demo player — on the live site the real file plays here.',
      latest: 'Latest additions', count: 'items', allLangs: 'All languages', clearLang: 'Clear the language filter',
    },
    govPage: {
      lede: 'Full transparency: who runs the association, what they decided, and what is being delivered.', rail: 'Governance sections', membersL: 'Members according to the approved formation.', meetingsL: 'Meetings held, their resolutions and minutes.', plansL: 'Operating plans approved by the board.', reportsL: 'Annual reports.', docsL: 'Approved documents and files, available to download.',
      noMembers: 'No members added yet.', noMeetings: 'No meetings published yet.', noPlans: 'No operational plans added yet.', noReports: 'No annual reports added yet.', noDocs: 'No published documents yet.', noArticles: 'No articles currently — new content will be added soon.',
      attend: 'Attendance', quorum: 'Quorum', decisions: 'Resolutions', minutes: 'Meeting minutes', meetingNo: 'Meeting no.', upcoming: 'Upcoming', docsT: 'Documents & files', articlesT: 'Articles', licNo: 'Licence no.', dlPdf: 'Download PDF', year: 'Year',
      pendingNote: 'Some documents are still being added — their files will be available soon.',
      docCount: 'Documents', lastUpdate: 'Last updated', pdfFormat: 'PDF format', searchDocs: 'Search documents', noMatch: 'No documents match your search', view: 'View', newWindow: '(opens in a new window)',
      download: 'Download', docOne: 'document', docMany: 'documents', searchIn: 'Search {name}…',
      // Doc 52 §1.4: the assembly hub page; §1.5: by-year grouping.
      viewAll: 'View all', latestMeetings: 'Latest meetings', membersT: 'Members', soon: 'Coming soon', hubError: 'The page could not be loaded.', noYear: 'No year',
    },
    gatePage: { pick: 'Choose your language', go: 'Enter', visit: 'Visit site', library: 'Open its library' },
    contactF: { name: 'Full name', email: 'Email address', msg: 'Message', sent: "Message received — we'll be in touch within two working days.", rateLimited: 'Too many attempts — please try again later.', emailInvalid: 'Please enter a valid email address.', directEmail: 'You can also reach us directly at:' },
    footer: {
      about: "A non-profit dedicated to Islamic da'wah, education and cultural exchange with African communities.", gov: 'Governance', rights: "Association for Da'wah and Education in African Languages – All rights reserved",
      quick: 'Quick links', contactT: 'Contact us', langsT: 'We teach in:', toTop: 'Back to top',
    },
    // Doc 50 §3: member cards and profile pages.
    member: {
      profile: 'Profile', profileOf: 'Profile of {name}', since: 'Since {year}', phone: 'Phone', email: 'Email',
      noBio: 'No bio has been added yet.', contactT: 'Contact', bodyT: 'Body', termT: 'Member since', error: "Couldn't load this member.", previewNote: 'Preview — this member is not published yet.',
    },
    // Doc 52 §3: partner pages.
    partners: {
      title: 'Success partners', lede: 'The organisations that share our mission of outreach and education.', all: 'View all partners', loadMore: 'Load more', empty: 'No partners published yet.',
      error: "Couldn't load the partners.", detailError: "Couldn't load this partner.", visit: "Visit the partner's website", prev: 'Previous partner', next: 'Next partner', back: 'All partners',
      previewNote: 'Preview — this partner is not published yet.', opensNew: '(opens in a new window)',
      spotOf: 'Partner {i} of {n}', page: 'Partner page', pick: 'Choose a partner',
    },
    // Doc 50 §2: news as posts.
    news: {
      title: 'News', lede: "The association's news and announcements.", all: 'All news', prev: 'Previous post (older)', next: 'Next post (newer)',
      empty: 'No news published yet.', emptyP: "The association's news and announcements will appear here once published.", error: "Couldn't load the news.",
      pages: 'News pages', page: 'Page {n}', prevPage: 'Previous', nextPage: 'Next', previewNote: 'Preview — this post is not published yet.',
    },
    admin: {
      wf: { fLink: 'Link', fLinkHint: 'A full URL (https://…) or a site path starting with /, e.g. /en/library/books. Leave empty for a card without a link.', badLink: 'The link must start with https:// or /' },
      libDocs: { fAuthorAr: 'Author (Arabic)', fAuthorEn: 'Author (English)', fPdf: 'File (PDF)', fExternal: 'Or an external link', fExternalHint: 'Without an uploaded PDF, the card opens this link (https://… or a path starting with /).', target: 'Target', needTarget: 'Upload a PDF or add a link before publishing.' },
      title: 'Admin dashboard', loginT: 'Sign in', loginP: 'Enter your email and password to continue.', email: 'Email address', pass: 'Password', login: 'Sign in', logout: 'Sign out', role: 'Content manager', roleAdmin: 'Admin', roleEditor: 'Editor', loginError: 'Incorrect email or password.', loginRateLimited: 'Too many attempts — please wait a moment before trying again.', forgotT: 'Forgot your password?', forgotSent: "If that email is registered, we've sent a password reset link.", resetT: 'Reset password', resetDone: 'Your password has been changed — you can now sign in.', acceptT: 'Create your password', acceptDone: 'Your account is ready — you can now sign in.', newPass: 'New password', currentPass: 'Current password', changePassT: 'Change password', changePassDone: 'Your password has been changed.', sessionsT: 'Active sessions', endSession: 'End session', endAllOther: 'End all other sessions', current: 'Current session', lastSeen: 'Last seen',
      groups: { home: 'Home page', library: 'Library', gov: 'Governance', other: 'Other pages', site: 'Site', system: 'Accounts', ops: 'Operations' },
      navFilter: 'Search the menu…', navFilterClear: 'Clear search', navEmpty: 'No results',
      myAccount: 'My account', sideCollapse: 'Collapse the sidebar', sideExpand: 'Expand the sidebar',
      // Doc 46 F4: licences, the map card, the donate note, the inbox type.
      f46: {
        licNumber: 'Number', issuerAr: 'Issuer (Arabic)', issuerEn: 'Issuer (English)', issuedOn: 'Issued on', expiresOn: 'Expires on', doc: 'Document (PDF or image)',
        primary: 'Primary', makePrimary: 'Make primary', primaryDone: 'This licence is now the primary one.', addLicence: 'Licence', primaryConfirmT: 'Change the primary licence?', primaryConfirmP: 'This licence and its number will replace the current one at the top of the licences page and in the site footer.', firstPrimaryHint: 'The first licence you add becomes the primary one.', primaryLocked: "The primary licence can't be deleted or un-marked; make another licence primary first.",
        mapT: 'Location on the map', mapP: "The map point on the Contact page. The map is built from these numbers only.", lat: 'Latitude', lng: 'Longitude', zoom: 'Zoom (3–19)', labelAr: 'Place name (Arabic)', labelEn: 'Place name (English)', provider: 'Map provider', osm: 'OpenStreetMap', google: 'Google Maps', addMap: 'Add a location', removeMap: 'Remove location', mapPreview: 'Map preview', mapInvalid: 'Enter a latitude between −90 and 90, a longitude between −180 and 180, a zoom from 3 to 19, and the Arabic place name.',
        donateAr: 'How to donate (Arabic)', donateEn: 'How to donate (English)', donateT: 'How to donate', managed: 'Managed by the licences', managedLink: 'Edit in Licences',
        type: 'Type', allTypes: 'All types', complaint: 'Complaint',
      },
      // Doc 52 §3.4: the partners dashboard.
      d52p: {
        allT: 'All partners', allP: 'The order here is the partners page order.', homeT: 'Landing page order', homeP: 'Only the partners shown on the landing page, in the order they appear.', cutoff: 'Only the first {n} are shown',
        settingsT: 'Section settings', settingsP: 'How many partners the landing page shows and how, and the partners page intro.', settingsReadOnly: 'Only an admin can change these.', limit: 'Partners on the landing page (1–24)', style: 'Display style', styleLogos: 'Logos', styleCards: 'Cards', styleSpotlight: 'Featured partner, rotating', styleSpotlightHint: 'Best for 3–8 partners',
        introAr: 'Partners page intro (Arabic)', introEn: 'Partners page intro (English)', colSlug: 'Slug', colHome: 'Landing page', colPage: 'Partners page', onHome: 'Show on the landing page', offHome: 'Hide from the landing page', onPage: 'Show on the partners page', offPage: 'Hide from the partners page',
        grpBasic: 'Basic', grpBrief: 'Bio', grpBody: 'Description', grpShow: 'Visibility', fSlug: 'URL slug', slugHint: 'Generated from the English name.', fBodyAr: 'Description (Arabic)', fBodyEn: 'Description (English)', fShowOnHome: 'Shown on the landing page', fShowOnPage: 'Shown on the partners page',
        needLogo: 'Add a logo first — a logo is required to show a partner on the landing page.', badUrl: 'The link must start with http:// or https://', badSlug: 'Slug: lowercase letters and digits, separated by single hyphens.', up: 'Up', down: 'Down', noneOnHome: 'No partners are shown on the landing page.', orderSaved: 'Order saved.',
      },
      // Doc 52 §1.6: the General Assembly hub screen.
      d52: {
        hubP: 'The General Assembly page: intro, cover image and summary. Members and meetings are managed on their own screens.', fIntroAr: 'Intro (Arabic)', fIntroEn: 'Intro (English)', fCover: 'Cover image', fDescAr: 'Summary (Arabic)', fDescEn: 'Summary (English)',
        manageMembers: 'Manage members', manageMeetings: 'Manage meetings', unpublishedHint: 'The page is unpublished — publish it first to open it.', notFound: 'The General Assembly was not found.', showAllBodies: 'Show all bodies', grpBasic: 'Basic', grpPage: 'Page',
      },
      // Org structure (018): the positions tree screen and the member's position field.
      org: {
        note: 'Shown on About → Organisational structure. General-assembly and board members are linked to their position on the Members screen.',
        addRoot: 'Top-level position', addChild: 'Add below', addChildTo: 'Add a position under “{name}”', edit: 'Edit', up: 'Move up', down: 'Move down', del: 'Delete',
        tree: 'Positions', preview: 'Preview', previewNote: 'As it will appear on the site (visible positions only).', previewEmpty: 'No visible positions yet.', empty: 'No positions yet.',
        holders: 'Members: {n}', hidden: 'Hidden', inUse: '“{name}” cannot be deleted until these are moved or removed:', usageMember: 'Member', usagePosition: 'Sub-position',
        depthLimit: 'This branch is at the limit (five levels).', tooDeep: 'The structure has five levels at most.',
        fName: 'Name (Arabic)', fNameEn: 'Name (English)', fParent: 'Reports to', parentHint: 'Keep “— Top of the structure —” for a top-level position. Five levels at most.', top: '— Top of the structure —',
        fTone: 'Box colour', tones: { auto: 'Automatic (by level)', neutral: 'Grey', sky: 'Blue', green: 'Green', brand: 'Association colour' },
        fShowHolders: 'Show the names of the holders', fPosition: 'Position in the org structure', positionHint: "The member's name appears under this position on the org structure page.", none: '— No position —',
      },
      menu: { overview: 'Overview', licences: 'Licences', hero: 'Hero & video', stats: 'Numbers & statistics', news: 'Latest news', beneficiaries: 'Beneficiaries', products: 'Our work fields', about: 'About us', books: 'Books', files: 'Files', features: 'Association features', partners: 'Success partners', contact: 'Contact us', audios: 'Audio', videos: 'Video', podcasts: 'Podcast', images: 'Photos', members: 'Members', orgChart: 'Org structure', meetings: 'Meetings', plans: 'Operating plan', reports: 'Annual reports', govdocs: 'Governance', allDocs: 'All documents', assembly: 'General assembly', strategicPlans: 'Strategic plan', financialReports: 'Financial reports', policies: 'Policies', regulations: 'Regulations', committees: 'Committees', gate: 'Choose your language', media: 'File library', submissions: 'Messages & donations', settings: 'Settings', audit: 'Audit log', editors: 'Users', mailSettings: 'Mail settings', mailTemplates: 'Mail templates', mailLog: 'Mail log', sessions: 'Sessions', cache: 'Cache' },
      add: 'Add', save: 'Save', cancel: 'Cancel', edit: 'Edit', del: 'Delete', pub: 'Published', draft: 'Draft', preview: 'Preview site', open: 'Open page',
      saved: 'Saved — the change is live on the site.', deleted: 'Deleted.',
      pubDone: 'Published', unpubDone: 'Reverted to draft', undo: 'Undo',
      fTitleAr: 'Title (Arabic)', fTitleEn: 'Title (English)', fSumAr: 'Description (Arabic)', fSumEn: 'Description (English)', fBodyAr: 'Body (Arabic)', fBodyEn: 'Body (English)', fDate: 'Date', fKind: 'Type', fBody: 'Body', fYt: 'YouTube ID', fThumb: 'Image', fName: 'Name', fLogo: 'Logo', fPhoto: 'Photo', fBrief: 'Brief', fUrl: 'Link', fYear: 'Year', fEmail: 'Email', fValue: 'Value', fLabel: 'Label', fFile: 'File', fAlt: 'Alt text', fIcon: 'Icon', fRole: 'Role', fPassword: 'Password', excerptHint: 'Shown on the news card (200 characters or fewer suggested).', cardPreview: 'Card preview', coverToPublish: 'Add a cover image before publishing.', coverHint: 'Required to publish — shown on the news card and its page.',
      // Doc 50 §6: users — create with a password or an invite.
      u: {
        add: 'User', newT: 'New user', accessT: 'How they sign in', modePassword: 'Set a password now', modeInvite: 'Send an email invite', inviteHint: 'The user sets their own password from the invite link.',
        generate: 'Generate', show: 'Show', hide: 'Hide', generatedNote: 'Copy the password now and hand it to the user — it will not be shown again.', copy: 'Copy', copied: 'Copied.',
        mustChange: 'Make the user change the password at first sign-in', notify: 'Send an "account created" email', notifyHint: 'The email does not include the password.',
        rules: { length: 'At least 10 characters', repeated_char: 'Not one repeated character', contains_identity: 'Not the name or email', common: "Not a common password or the site's name" },
        created: 'Account created.', inviteSent: 'Invite sent.', emailTaken: 'This email is already in use.',
        setPassT: 'Set a new password (optional)', revokeAll: 'Sign out of every device', selfPassHint: 'To change your own password use the account page:', selfPassLink: 'Change password', passSet: 'Password set.',
        lock: 'Lock account', unlock: 'Unlock account', lockT: 'Lock this account?', lockP: 'The user cannot sign in until it is unlocked, and their sessions end.', unlockT: 'Unlock this account?', unlockP: 'The user can sign in again.',
        locked: 'Account locked.', unlocked: 'Account unlocked.', pending: 'Invite pending', resend: 'Resend invite', resent: 'Invite resent.', mustChangeBanner: 'You must change your password before continuing.', status: 'Status',
      },
      mGrpBasic: 'Basic details', mPreviewProfile: 'Preview profile', mNoPhoto: 'No photo', mNoBio: 'No bio', mGrpBrief: 'Bio', mGrpProfile: 'Description', mGrpContact: 'Contact (optional)', fJobAr: 'Job title (Arabic)', fJobEn: 'Job title (English)', fJob: 'Job title',
      briefHint: "Shown on the member's card.", fProfileAr: 'Description (Arabic)', fProfileEn: 'Description (English)', fPhone: 'Phone',
      contactWarn: "Shown publicly on the member's page.", badPhone: 'Invalid phone — digits, spaces, + ( ) - only, 6 to 30 characters.', badEmail: 'Invalid email address.', viewPage: 'View page',
      iconSearch: 'Search icons…', iconNone: "No icon (the type's own)", iconSuggested: 'Icon suggested from the link', footerPreview: 'Footer preview', footerPreviewP: 'The published channels as the site footer will show them, with the one you are editing.',
      valPhone: 'Number (international +…)', valWhatsapp: 'WhatsApp number (international +…)', valEmail: 'Email address', valSocial: 'Account name', valAddress: 'Address', valHours: 'Opening hours', urlSocial: 'Account link',
      chPhone: 'Invalid number — digits, spaces, + ( ) - only.', chWhatsapp: 'A WhatsApp number in international form: + and the country code.', chEmail: 'Invalid email address.', chUrl: 'A valid https:// link is required for a social account.',
      fRoleAr: 'Role (Arabic)', fRoleEn: 'Role (English)', fNo: 'Meeting no.', fPlaceAr: 'Venue (Arabic)', fPlaceEn: 'Venue (English)', fAttend: 'Attendees', fTotal: 'Total members', fDecAr: 'Resolutions (Arabic)', fDecEn: 'Resolutions (English)', fMinutes: 'Minutes (PDF)', fPrice: 'Contribution (SAR)', fCode: 'Language code', fNative: 'Native name', fDir: 'Writing direction',
      fLang: 'Language', fCover: 'Cover image', fVideoCover: 'Video thumbnail', fVideoCoverHint: 'Fetched from YouTube when a new link is saved; you can replace it with an image from the file library.', fetchYoutubeThumb: 'Fetch from YouTube', fDur: 'Duration', fByAr: 'Presenter / speaker (Arabic)', fByEn: 'Presenter / speaker (English)', fSeriesAr: 'Series name (Arabic)', fSeriesEn: 'Series name (English)', fEp: 'Episode no.', fAudio: 'Audio file', fNative2: 'Title in its language', fImage: 'Photo', fYear2: 'Year', fVersion: 'Version', fEffective: 'Effective date', fCategory: 'Category', fSlug: 'Slug', fTerm: 'Term start', fSourceUrl: 'Source link', fEmbedNote: 'The source type is detected automatically from the link.', fPersonNameAr: "Person's name (Arabic)", fPersonNameEn: "Person's name (English)", fPersonRoleAr: 'Role (Arabic)', fPersonRoleEn: 'Role (English)', fPersonRoleHint: 'e.g. “Hausa course graduate”', fCountryAr: 'Country (Arabic)', fCountryEn: 'Country (English)', fProgrammeAr: 'Programme or course (Arabic)', fProgrammeEn: 'Programme or course (English)', fRating: 'Rating', fContentLang: 'Related language', fFeatured: 'Show on the home page', fMainCard: 'Featured — main card', fMainCardHint: 'Shown as the large card in its home-page section. If several are featured, the newest is used.', fExcerptHint: 'Leave empty to use the start of the text', fPostBodyAr: 'Post text (Arabic)', fPostBodyEn: 'Post text (English)', fSlugHint: 'Lower-case letters, digits and hyphens only', attT: 'Images and files', attSaveFirst: 'Save the post first, then add images and PDFs', attAdd: 'Add images or PDFs', attCapAr: 'Caption (Arabic)', attCapEn: 'Caption (English)', attRemoveT: 'Remove this attachment?', attRemoveP: "It's removed from the post only; the file stays in the media library.", attEmpty: 'No attachments yet.', fCtaUrlAr: 'Button link (Arabic)', fCtaUrlEn: 'Button link (English)', fHttpsHint: 'Must start with https://', fNameAr: 'Name (Arabic)', fNameEn: 'Name (English)', fLabelAr: 'Label (Arabic)', fLabelEn: 'Label (English)', fBriefAr: 'Brief (Arabic)', fBriefEn: 'Brief (English)',
      // Doc 46 C3: PDF previews, missing files, refresh cover.
      media46: { previewFailed: "Couldn't create the PDF's preview; the file itself was uploaded.", uploaded: 'File uploaded; it is highlighted in the library.', alreadyInLibrary: 'This file is already in the library, so it was not added again. It is highlighted.', makePreviews: 'Create missing previews', makingPreviews: 'Creating previews', previewsDone: 'Previews created.', previewsFailed: 'These files got no preview:', allFiles: 'All files', missingFiles: 'Missing files', fileMissing: 'File missing', usedIn: 'Used in', unused: 'Not used', refreshCover: 'Refresh cover from source', coverRefreshed: 'Cover refreshed.', refreshHint: 'Fetches the cover from YouTube, SoundCloud or Spotify again.' },
      mediaP: 'Every uploaded file in one place. Alt text is required for images.', upload: 'Upload', dropImg: 'Drop an image or PDF here, or click to choose', dropHint: 'Images up to 5 MB · PDF up to 10 MB', altReq: 'Arabic alt text is required for images.', kindImage: 'Image', kindPdf: 'PDF', altMissing: 'No alt text', priceHint: 'Numbers only, e.g. 199', view: 'View', pick: 'Choose a file', pickT: 'Select a file', none: 'None', remove: 'Remove', replace: 'Replace', inUse: 'in use', cantDelete: 'Cannot delete — this file is used in:', items: 'items', svgReject: 'SVG files are not allowed.', tooBig: 'File is larger than allowed.', tooManyPx: 'The image has too many pixels (24 megapixels at most, e.g. 6000×4000) — downscale it and upload again.', badType: 'File type not allowed.', noThumb: 'Cannot publish without an image.', attsT: 'Attachments', addAtt: 'Add attachment', noAtts: 'No attachments.', caption: 'Caption',
      mdBold: 'Bold', mdItalic: 'Italic', mdH2: 'Heading', mdList: 'List', mdNum: 'Numbered', mdLink: 'Link', mdPreview: 'Preview', mdChars: 'chars', mdNote: 'Body is written in Markdown.',
      pdplWarn: 'Personal data that will be public — confirm consent before publishing.', recent: 'Recent changes', noActivity: 'No changes yet.',
      note: 'One screen for every page and section of the site. Pick a section in the sidebar, or from the map below.', sample: "Sample content — add the association's real material here.",
      handled: 'Handled', markHandled: 'Mark handled', nothing: 'Nothing here yet.', newT: 'Add item', editT: 'Edit item', req: 'This field is required.',
      confirmT: 'Confirm deletion', confirmP: 'This item will be permanently deleted.', yes: 'Yes, delete', cantDeleteSelf: "You can't delete your own account.", cantDemoteSelf: "You can't change your own role.", lastAdminErr: 'At least one admin must remain.', emailDup: 'That email is already in use.', lockedBadge: 'Locked', unlockBtn: 'Unlock',
      discardT: 'Discard changes?', discard: 'Discard', keepEditing: 'Keep editing',
      pageOf: 'Page', sectionOf: 'Home section', manages: 'Manages', count: 'Count', moveUp: 'Move up', moveDown: 'Move down',
      search: 'Search', searchPh: 'Search…', truncatedNote: 'Showing the first {shown} of {total} — search and filtering only cover the loaded rows.', reorderDisabledHint: 'Reordering is disabled while searching or filtering — clear the search to reorder.',
      revert: 'Revert changes', invalidField: 'Please check this field.',
      tooLong: 'At most {max} characters ({n} now).', tooLongServer: 'At most {max} characters.', unknownKeys: 'The server rejected fields it does not know: {keys}. The server may be older than this dashboard — tell the technical admin.', invalidNamed: 'The value in “{name}” was not accepted.', apiVersion: 'API version',
      handledFilter: 'Status', all: 'All', kindFilter: 'Type', totalOf: 'of', downloads: 'downloads', resolve: 'Resolve source type', broken: 'Broken links', checkBroken: 'Check links',
      mailEnabled: 'Enable sending mail', mailDriver: 'Driver', mailHost: 'Host', mailPort: 'Port', mailEncryption: 'Encryption', mailUsername: 'Username', mailPasswordSet: 'Password is set', mailFromNameAr: 'From name (Arabic)', mailFromNameEn: 'From name (English)', mailFromEmail: 'From email', mailReplyTo: 'Reply-to', mailNotify: 'Notify email', testMail: 'Send test email', testMailTo: 'Send to', lastTest: 'Last test', mailKey: 'Key', mailSubjectAr: 'Subject (Arabic)', mailSubjectEn: 'Subject (English)', mailVars: 'Available variables', mailEnabledCol: 'Enabled', mailLogTo: 'To', mailLogStatus: 'Status', mailLogAttempts: 'Attempts', mailLogRetry: 'Retry', cacheClearTag: 'Clear tag', cacheClearAll: 'Clear all', cacheEntries: 'entries', cacheBytes: 'approx. size',
      confirmClearAllT: 'Confirm full clear', confirmClearAllP: 'This clears the entire cache, across every tag.',
      inviteT: 'Invite a user', invited: 'Invite sent.', fEntity: 'Type', fActor: 'User', entityFilter: 'Filter by type', actorFilter: 'Filter by user', confirmEraseT: 'Confirm permanent deletion', confirmEraseP: 'This permanently erases this item (personal-data erasure) — this cannot be undone.', donation: 'Donation', message: 'Message',
    },
    notFound: 'Page not found',
  },
} as const;

export type Locale = keyof typeof T;
export type UiStrings = (typeof T)[Locale];
