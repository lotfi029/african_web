#!/usr/bin/env node
/**
 * Seeds Beneficiaries test posts into a LOCAL africa_api (docs/44 §2.2).
 *
 * Re-runnable: every post it creates has a `dev-seed-` slug, and each run
 * first deletes the posts with that prefix (their attachments cascade), then
 * creates them again. The generated images and PDFs are deterministic, so the
 * API's checksum dedup hands back the same media assets on every run instead
 * of piling up copies.
 *
 * What it covers (docs/44 §2.2):
 *   - published and draft posts
 *   - with and without text
 *   - 0, 1 and 5+ attachments, mixing images and PDFs (every image gets Arabic alt text)
 *   - rating, country, programme and a language on some posts
 *   - 2 featured posts
 *   - two posts with the same publishedOn (the prev/next tie-break)
 *
 * Local only, by construction: it refuses any API_ORIGIN whose host isn't
 * localhost / 127.0.0.1 / ::1. It never reads a .env file; credentials come
 * from the process env (a throwaway local admin), never from this file.
 *
 * Usage:
 *   API_ORIGIN=http://localhost:3900 ADMIN_EMAIL=… ADMIN_PASSWORD=… node scripts/dev-seed-beneficiaries.mjs
 * (ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD, as check:contract uses, work too.)
 */
import { deflateSync } from 'node:zlib';

const API_ORIGIN = process.env.API_ORIGIN || 'http://localhost:3900';
const EMAIL = process.env.ADMIN_EMAIL || process.env.ADMIN_TEST_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD || process.env.ADMIN_TEST_PASSWORD;
const SLUG_PREFIX = 'dev-seed-';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function assertLocal(origin) {
  let host;
  try {
    host = new URL(origin).hostname;
  } catch {
    throw new Error(`API_ORIGIN is not a URL: ${origin}`);
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to seed ${origin}: this script only ever talks to a local API (localhost/127.0.0.1).`);
  }
}

// ---------------------------------------------------------------- files ----

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A small RGB PNG: a two-colour diagonal band pattern, unique per `seed`. */
function png(width, height, [r1, g1, b1], [r2, g2, b2], seed) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const band = Math.floor((x + y + seed * 7) / (24 + seed)) % 2 === 0;
      const o = row + 1 + x * 3;
      raw[o] = band ? r1 : r2;
      raw[o + 1] = band ? g1 : g2;
      raw[o + 2] = band ? b1 : b2;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** A minimal, valid one-page PDF with a line of text. */
function pdf(text) {
  const stream = `BT /F1 24 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// ------------------------------------------------------------------ api ----

let cookie = '';
let csrf = '';

async function request(method, path, body, { form } = {}) {
  const headers = { Cookie: cookie };
  if (method !== 'GET') headers['X-CSRF-Token'] = csrf;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API_ORIGIN}/api/v1${path}`, { method, headers, body: payload });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${json?.code ?? ''} ${json?.title ?? text.slice(0, 200)}`);
  return json;
}

async function login() {
  const res = await fetch(`${API_ORIGIN}/api/v1/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login → ${res.status}`);
  cookie = (res.headers.getSetCookie?.() ?? [res.headers.get('set-cookie') ?? '']).map((c) => c.split(';')[0]).join('; ');
  csrf = (await res.json()).csrfToken;
}

async function upload(name, bytes, mime, altAr, altEn) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mime }), name);
  const asset = await request('POST', '/admin/media', undefined, { form });
  if (asset.kind === 'image' && asset.altAr !== altAr) {
    return request('PATCH', `/admin/media/${asset.id}`, { altAr, altEn });
  }
  return asset;
}

async function deleteOldSeeds() {
  let page = 1;
  const doomed = [];
  for (;;) {
    const res = await request('GET', `/admin/beneficiaries?limit=100&page=${page}`);
    doomed.push(...res.data.filter((p) => p.slug?.startsWith(SLUG_PREFIX)));
    if (page * res.limit >= res.total) break;
    page++;
  }
  for (const post of doomed) await request('DELETE', `/admin/beneficiaries/${post.id}`);
  return doomed.length;
}

// ---------------------------------------------------------------- posts ----

const TEAL = [48, 79, 80];
const SAND = [186, 168, 126];
const CREAM = [241, 234, 218];
const INK = [30, 42, 41];

async function main() {
  assertLocal(API_ORIGIN);
  if (!EMAIL || !PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (a local throwaway admin) in the process env.');

  await login();
  console.log(`Seeding Beneficiaries into ${API_ORIGIN}`);
  console.log(`- removed ${await deleteOldSeeds()} earlier ${SLUG_PREFIX}* post(s)`);

  const languages = new Set((await request('GET', '/languages')).map((l) => l.code));
  const lang = (code) => (languages.has(code) ? code : null);

  const img = (i, w, h, a, b, altAr, altEn) => upload(`dev-seed-${i}.png`, png(w, h, a, b, i), 'image/png', altAr, altEn);
  const images = [
    await img(1, 480, 300, TEAL, SAND, 'صورة حفل تخرج دورة الهوسا', 'Hausa course graduation photo'),
    await img(2, 480, 300, SAND, CREAM, 'صورة من الدرس الأسبوعي', 'A photo from the weekly lesson'),
    await img(3, 300, 480, INK, TEAL, 'صورة شخصية للمستفيدة', "The beneficiary's portrait"),
    await img(4, 480, 360, CREAM, TEAL, 'صورة الشهادة', 'The certificate'),
    await img(5, 480, 300, TEAL, INK, 'صورة من الحلقة القرآنية', 'A photo from the Quran circle'),
  ];
  const pdfs = [
    await upload('dev-seed-certificate.pdf', pdf('Dev seed - certificate'), 'application/pdf'),
    await upload('dev-seed-letter.pdf', pdf('Dev seed - thank-you letter'), 'application/pdf'),
  ];

  const base = {
    titleEn: null, excerptAr: null, excerptEn: null, bodyEn: null,
    personNameEn: null, personRoleAr: null, personRoleEn: null,
    countryAr: null, countryEn: null, programmeAr: null, programmeEn: null,
    rating: null, languageCode: null, coverAssetId: null, isFeatured: false,
  };
  const posts = [
    {
      slug: 'amina-hassan', publish: true,
      data: {
        titleAr: 'تعلّمت القراءة بلغتي الأم للمرة الأولى', titleEn: 'I learned to read in my mother tongue for the first time',
        personNameAr: 'أمينة حسن', personNameEn: 'Amina Hassan', personRoleAr: 'خريجة دورة الهوسا', personRoleEn: 'Hausa course graduate',
        countryAr: 'نيجيريا', countryEn: 'Nigeria', programmeAr: 'دورة الهوسا', programmeEn: 'Hausa course',
        rating: 5, languageCode: lang('ha'), publishedOn: '2026-09-20', isFeatured: true, coverAssetId: images[0].id,
        bodyAr: '## بداية الرحلة\n\nالتحقت بالدورة وأنا لا أعرف **حرفًا واحدًا**. بعد ستة أشهر:\n\n- أقرأ الكتب بلغتي\n- أعلّم أبنائي\n\n> كانت أجمل سنة في حياتي.',
        bodyEn: '## How it started\n\nI joined the course unable to read **a single letter**. Six months later:\n\n- I read books in my language\n- I teach my children\n\n> It was the best year of my life.',
      },
      attachments: [[images[0], 'حفل التخرج', 'Graduation'], [images[1], 'الدرس الأسبوعي', 'Weekly lesson'], [images[2], null, null], [images[3], 'الشهادة', 'The certificate'], [pdfs[0], 'شهادة الإتمام', 'Completion certificate'], [pdfs[1], null, null]],
    },
    {
      slug: 'yusuf-abdallah', publish: true,
      data: {
        titleAr: 'الدروس المسجلة غيّرت يومي', titleEn: 'The recorded lessons changed my day',
        personNameAr: 'يوسف عبدالله', personNameEn: 'Yusuf Abdallah', personRoleAr: 'مستمع للبودكاست', personRoleEn: 'Podcast listener',
        rating: 4, publishedOn: '2026-09-18', isFeatured: true,
        bodyAr: 'أستمع إلى الحلقات في طريقي إلى العمل كل يوم.', bodyEn: 'I listen to the episodes on my way to work every day.',
      },
      attachments: [],
    },
    {
      // Same publishedOn as yusuf-abdallah: the prev/next tie-break (by id).
      slug: 'fatima-bello', publish: true,
      data: {
        titleAr: 'صورة من حلقة التحفيظ', titleEn: 'A photo from the memorisation circle',
        personNameAr: 'فاطمة بيلو', personNameEn: 'Fatima Bello',
        publishedOn: '2026-09-18', bodyAr: null,
      },
      attachments: [[images[4], 'الحلقة القرآنية', 'The Quran circle']],
    },
    {
      slug: 'ibrahim-mwangi', publish: true,
      data: {
        titleAr: 'رسالة شكر من كينيا', titleEn: 'A thank-you letter from Kenya',
        personNameAr: 'إبراهيم موانجي', personNameEn: 'Ibrahim Mwangi', countryAr: 'كينيا', countryEn: 'Kenya',
        languageCode: lang('sw'), publishedOn: '2026-09-10',
        bodyAr: 'أرفقت رسالة الشكر التي كتبها طلاب الحلقة.', bodyEn: 'Attached is the letter the circle students wrote.',
      },
      attachments: [[pdfs[1], 'رسالة الشكر', 'Thank-you letter']],
    },
    {
      slug: 'khadija-tesfaye', publish: true,
      data: {
        titleAr: 'تعلّم الأمهرية مع أطفالي', titleEn: 'Learning Amharic with my children',
        personNameAr: 'خديجة تسفاي', personNameEn: 'Khadija Tesfaye', personRoleAr: 'ولية أمر', personRoleEn: 'Parent',
        countryAr: 'إثيوبيا', countryEn: 'Ethiopia', programmeAr: 'برنامج الأسرة', programmeEn: 'Family programme',
        rating: 3, languageCode: lang('am'), publishedOn: '2026-08-30',
        bodyAr: 'البرنامج جعل التعلم نشاطًا عائليًا.', bodyEn: 'The programme turned learning into a family activity.',
      },
      attachments: [],
    },
    {
      slug: 'draft-omar', publish: false,
      data: {
        titleAr: 'مسودة: قصة عمر', titleEn: "Draft: Omar's story",
        personNameAr: 'عمر سيسي', personNameEn: 'Omar Cisse', publishedOn: '2026-09-25',
        bodyAr: 'هذه مسودة لم تُنشر بعد.', bodyEn: 'This draft is not published yet.',
      },
      attachments: [[images[1], null, null], [pdfs[0], null, null]],
    },
    {
      slug: 'draft-empty', publish: false,
      data: { titleAr: 'مسودة بلا نص ولا مرفقات', personNameAr: 'مجهول', publishedOn: '2026-09-26', bodyAr: null },
      attachments: [],
    },
  ];

  for (const spec of posts) {
    const created = await request('POST', '/admin/beneficiaries', { ...base, ...spec.data, isPublished: false });
    const slug = SLUG_PREFIX + spec.slug;
    await request('PATCH', `/admin/beneficiaries/${created.id}`, { slug }); // unpublished: no redirect row
    for (const [asset, captionAr, captionEn] of spec.attachments) {
      await request('POST', `/admin/beneficiaries/${created.id}/attachments`, { assetId: asset.id, captionAr, captionEn });
    }
    if (spec.publish) await request('PATCH', `/admin/beneficiaries/${created.id}/publish`, { isPublished: true });
    const counts = `${spec.attachments.length} attachment(s)`;
    console.log(`- ${spec.publish ? 'published' : 'draft    '} ${slug} (${counts}${spec.data.isFeatured ? ', featured' : ''})`);
  }
  console.log('Done.');
}

main().catch((err) => {
  console.error(String(err?.message ?? err));
  process.exitCode = 1;
});
