import type { Locale } from './i18n-strings';

export const ERROR_MESSAGES: Record<string, Record<Locale, string>> = {
  NOT_FOUND: { ar: 'هذا العنصر غير موجود.', en: 'This item could not be found.' },
  VALIDATION_FAILED: { ar: 'يرجى مراجعة البيانات المدخلة.', en: 'Please check the submitted data.' },
  RATE_LIMITED: { ar: 'محاولات كثيرة جداً — يرجى المحاولة لاحقاً.', en: 'Too many attempts — please try again later.' },
  FEATURE_DISABLED: { ar: 'هذه الخدمة غير متاحة حالياً.', en: 'This feature is not available yet.' },
  // Plan B0 — the 14 codes below are admin-only (africa_api's
  // error-codes.ts:5-23 defines 16 total, plus CONFLICT/INTERNAL_ERROR as
  // filter fallbacks; the four above already covered the public-site half).
  UNAUTHENTICATED: { ar: 'يرجى تسجيل الدخول للمتابعة.', en: 'Please sign in to continue.' },
  FORBIDDEN: { ar: 'لا تملك صلاحية القيام بهذا الإجراء.', en: 'You do not have permission to do this.' },
  ASSET_IN_USE: { ar: 'هذا الملف مستخدم في عناصر أخرى ولا يمكن حذفه.', en: 'This file is in use elsewhere and cannot be deleted.' },
  RESOURCE_IN_USE: { ar: 'هذا العنصر مرتبط بعناصر أخرى ولا يمكن حذفه.', en: 'This item is referenced by other records and cannot be deleted.' },
  ALT_TEXT_REQUIRED: { ar: 'أدخل نصاً بديلاً بالعربية قبل إرفاق هذه الصورة.', en: 'Add Arabic alt text before attaching this image.' },
  // Doc 49 §5 / doc 50 §6.
  EMAIL_TAKEN: { ar: 'البريد مستخدم مسبقًا.', en: 'This email is already in use.' },
  ALREADY_ACTIVE: { ar: 'هذا الحساب مفعّل بالفعل — لا دعوة لإعادة إرسالها.', en: 'This account is already active — there is no invite to resend.' },
  WEAK_PASSWORD: { ar: 'كلمة المرور ضعيفة — راجع الشروط.', en: 'The password is too weak — check the rules.' },
  PASSWORD_CHANGE_REQUIRED: { ar: 'يجب تغيير كلمة المرور قبل المتابعة.', en: 'You must change your password before continuing.' },
  LAST_ADMIN: { ar: 'لا يمكن حذف أو تعديل آخر حساب مدير في النظام.', en: 'The last remaining admin account cannot be deleted or changed.' },
  SLUG_TAKEN: { ar: 'هذا المعرف مستخدم من قبل.', en: 'This slug is already in use.' },
  PUBLISH_BLOCKED: { ar: 'لا يمكن نشر هذا العنصر — راجع البيانات الناقصة.', en: 'This item cannot be published — check for missing data.' },
  // docs/42 §5.5 — Beneficiaries attachments (both 409).
  ATTACHMENT_EXISTS: { ar: 'هذا الملف مرفق بالفعل.', en: 'This file is already attached.' },
  ATTACHMENT_LIMIT: { ar: 'الحد الأقصى 20 مرفقًا لكل منشور.', en: 'A post can have at most 20 attachments.' },
  UNSUPPORTED_PROVIDER: { ar: 'هذا الرابط من مزود غير مدعوم.', en: 'This link is from an unsupported provider.' },
  SOURCE_TYPE_MISMATCH: { ar: 'نوع المصدر لا يطابق نوع هذا العنصر.', en: "This source type doesn't match the item's type." },
  UNKNOWN_VARIABLE: { ar: 'القالب يحتوي على متغيّر غير معروف.', en: 'The template uses an unknown variable.' },
  NOT_IMPLEMENTED: { ar: 'هذه الميزة غير متاحة بعد.', en: 'This feature is not implemented yet.' },
  CONFLICT: { ar: 'هذا الإجراء يتعارض مع حالة العنصر الحالية.', en: "This action conflicts with the item's current state." },
  // Doc 45 §B: PDF previews and cover refresh.
  PREVIEW_NOT_PDF: { ar: 'المعاينة تُنشأ لملفات PDF فقط.', en: 'Previews are only created for PDF files.' },
  COVER_NOT_REFRESHABLE: { ar: 'لا يمكن تحديث غلاف هذا العنصر من مصدره (يلزم رابط يوتيوب أو ساوندكلاود أو سبوتيفاي).', en: "This item's cover can't be refreshed from its source (it needs a YouTube, SoundCloud or Spotify link)." },
  ARTWORK_UNAVAILABLE: { ar: 'تعذر جلب الصورة من المصدر؛ الغلاف لم يتغير.', en: "Couldn't fetch the image from the source; the cover is unchanged." },
  // Doc 45 §E: licences and the settings they manage.
  PRIMARY_REQUIRED: { ar: 'يجب أن يبقى ترخيص أساسي؛ اجعل ترخيصاً آخر أساسياً أولاً.', en: 'There must be a primary licence; make another licence primary first.' },
  MANAGED_BY_LICENCE: { ar: 'هذه القيمة تأتي من الترخيص الأساسي؛ عدّلها من صفحة التراخيص.', en: 'This value comes from the primary licence; edit it in Licences.' },
  // AFRICA-PERF-1.1: the API's image queue is full (503); retrying shortly works.
  SERVICE_BUSY: { ar: 'المعالجة مشغولة، أعد المحاولة بعد لحظات.', en: 'Processing is busy — try again in a moment.' },
  INTERNAL_ERROR: { ar: 'حدث خطأ في الخادم. حاول لاحقاً.', en: 'A server error occurred. Please try again later.' },
  UNKNOWN: { ar: 'حدث خطأ غير متوقع.', en: 'An unexpected error occurred.' },
};

/**
 * docs/42 §5.5: messages for a code *and* the `field` the API names in the
 * problem body, where the code alone is too vague to act on. PUBLISH_BLOCKED
 * on a beneficiary post says either "this has nothing to show" (`bodyAr`) or
 * "this would leave it with nothing to show" (`attachments`).
 */
export const FIELD_ERROR_MESSAGES: Record<string, Record<string, Record<Locale, string>>> = {
  // Doc 49 §4.3 / doc 50 §5.2: a contact channel's value or link breaks its type's rule.
  VALIDATION_FAILED: {
    value: { ar: 'القيمة لا تناسب نوع القناة — راجع الرقم أو البريد.', en: "The value doesn't fit the channel type — check the number or email." },
    url: { ar: 'الرابط غير مقبول — https:// فقط لحسابات التواصل، ولا رابط للعنوان أو ساعات العمل.', en: 'Link not accepted — https:// only for social accounts, and none for an address or opening hours.' },
  },
  PUBLISH_BLOCKED: {
    bodyAr: { ar: 'أضف نصًا أو مرفقًا واحدًا على الأقل قبل النشر.', en: 'Add text or at least one attachment before publishing.' },
    attachments: { ar: 'ألغِ نشر المنشور أو أضف نصًا قبل حذف آخر مرفق.', en: 'Unpublish the post or add text before removing its last attachment.' },
    // Doc 45 §E2: a licence is published only with its document.
    assetId: { ar: 'أرفق وثيقة الترخيص قبل النشر.', en: 'Attach the licence document before publishing.' },
    // Doc 49 §2 / doc 50 §2.6: a news post (and a library item) needs a cover to publish.
    coverAssetId: { ar: 'أضف صورة غلاف قبل النشر.', en: 'Add a cover image before publishing.' },
  },
};

/** `messageFor`, refined by the problem body's `field` when one is known. */
export function messageForProblem(code: string | undefined, field: unknown, locale: Locale): string {
  const specific = code && typeof field === 'string' ? FIELD_ERROR_MESSAGES[code]?.[field]?.[locale] : undefined;
  return specific ?? messageFor(code, locale);
}

export function messageFor(code: string | undefined, locale: Locale): string {
  return (code && ERROR_MESSAGES[code]?.[locale]) ?? ERROR_MESSAGES['UNKNOWN'][locale];
}
