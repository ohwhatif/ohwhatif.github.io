/**
 * Option B Ready-to-Launch Non-Blog SEO & AI-Search (GEO) Builder for Pocket Drummer (NoDrummer)
 *
 * Single source of truth: reads real groove metadata directly from nodrummer/grooves.js
 * and kit labels from nodrummer/i18n.js — zero drift.
 *
 * SAFE OPTION B DEFAULT (without --publish):
 *   - Keeps /nodrummer/ PRIVATE (does NOT touch robots.txt or nodrummer/index.html noindex).
 *   - Generates & validates all 24 pure-language EN/ZH preset pages into --out <dir> (default: /tmp/nodrummer-seo-preview).
 *
 * ONE-COMMAND LAUNCH (with --publish):
 *   - Writes all 24 pure-language preset pages to /drum-beats/<slug>/ and /zh/drum-beats/<slug>/.
 *   - Updates robots.txt (removes Disallow: /nodrummer/) and nodrummer/index.html (enables index, follow + canonical + JSON-LD).
 *   - Appends all 25 URLs with hreflang into sitemap-home.xml (keeping all Aurora URLs intact).
 *   - Optionally pings IndexNow when combined with --ping-indexnow.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ohwhatif.com';
const APP_URL = `${SITE}/nodrummer/`;
const INDEXNOW_KEY = '4f9b2c8e1a6d4370b5c9e2f8a1d3076e';

// Load real grooves & kit metadata directly from nodrummer/
function loadNodrummerCatalog() {
  const w = {};
  new Function('window', fs.readFileSync(path.join(ROOT, 'nodrummer', 'grooves.js'), 'utf8'))(w);
  new Function('window', fs.readFileSync(path.join(ROOT, 'nodrummer', 'i18n.js'), 'utf8'))(w);
  const byId = new Map((w.PocketGrooves || []).map(g => [g.id, g]));
  return { byId, kitMeta: w.PocketI18n?.KIT_META || {} };
}

const PRESET_PAGES = [
  {
    slug: 'bpm-detector',
    grooveId: 'campfire-folk',
    kit: 'cajon',
    bpm: 96,
    enTitle: 'Free Online Mic BPM Detector & Offline Beat Tracker',
    zhTitle: '免費線上麥克風測 BPM 與聽歌抓拍（音訊不上傳）',
    enH1: 'Online Microphone BPM Detector & Beat Tracker',
    zhH1: '線上麥克風聽歌測 BPM 與自動配鼓',
    enLead: 'Play acoustic guitar, hum, or hold your phone near a speaker. Pocket Drummer (NoDrummer) runs Beat This! (ONNX WASM) and BeatNet right in your browser to find the tempo and match an acoustic groove—no audio uploads, no login.',
    zhLead: '彈木吉他、隨口哼唱，或直接把手機靠近喇叭播歌。Pocket Drummer（NoDrummer / 鼓手沒來）就在瀏覽器裡抓拍、找速度，順手配出合拍的原聲鼓，音訊不上傳也不用登入。',
    enUse: 'Finding the tempo of a song you are learning, dropping an acoustic Cajon or Brush beat under your strumming, or checking local MP3 and WAV files without sending them to a server.',
    zhUse: '抓出想練歌曲的 BPM、自彈自唱時配木箱鼓伴奏，或在不上傳音檔的前提下直接本機分析 MP3 / WAV。'
  },
  {
    slug: 'cajon-acoustic-guitar',
    grooveId: 'campfire-folk',
    kit: 'cajon',
    bpm: 96,
    enTitle: 'Free Online Cajon Drum Machine for Acoustic Guitar (No Login)',
    zhTitle: '免費線上木箱鼓伴奏機（吉他自彈自唱・免登入）',
    enH1: 'Free Online Cajon Drum Backing Track for Acoustic Guitar',
    zhH1: '免費線上木箱鼓 Cajon 吉他彈唱伴奏機',
    enLead: 'A dry click track kills the feel of an acoustic song. Open a warm CC0 studio Cajon groove with quick Verse (1), Chorus (2), Fill (F), and End (E) controls right in your browser.',
    zhLead: '節拍器太乾？打開就能用的原木 Cajon 伴奏台，手邊就能切主歌（1）、副歌（2）、過門（F）與收尾（E），免註冊也沒有廣告。',
    enUse: 'Singer-songwriters, acoustic duo rehearsals, street sessions, and everyday 8-beat folk strumming.',
    zhUse: '木吉他自彈自唱、雙人木吉他排練、街頭演出練歌與民謠八分音符刷弦。'
  },
  {
    slug: '5-4-jazz-drum-loop',
    grooveId: 'take-five-54',
    kit: 'brush',
    bpm: 120,
    enTitle: 'Free 5/4 Jazz Drum Loop Online — Acoustic Brush Backing Track + MIDI/WAV',
    zhTitle: '免費線上 5/4 五拍爵士鼓點循環（輕刷鼓・可匯出 MIDI/WAV）',
    enH1: '5/4 Jazz Brush Drum Loop & Odd-Meter Backing Track',
    zhH1: '5/4 五四拍爵士輕刷鼓伴奏與奇數拍練習機',
    enLead: 'Practice Take Five-style 5/4 jazz phrasing with warm brushed snare sweeps, smooth tempo control (92–168 BPM), Speed Trainer, and direct 8-bar .MID / 2-bar .WAV export.',
    zhLead: '適合練習 5/4 拍（3+2 律動）的爵士輕刷鼓伴奏，支援 92–168 BPM 調速、漸進加速練習，也可以直接匯出 .MID 或 .WAV 循環。',
    enUse: 'Jazz standards in 5/4, odd-meter improvisation, piano and guitar comping, and Speed Trainer drills.',
    zhUse: '練習 Take Five 類五拍爵士曲、奇數拍即興、鋼琴／吉他和弦伴奏與漸進練速。'
  },
  {
    slug: '7-8-prog-drum-beat',
    grooveId: 'prog-pulse-78',
    kit: 'folk',
    bpm: 136,
    enTitle: 'Free 7/8 Drum Backing Track Online — Odd-Time Prog Groove & Speed Trainer',
    zhTitle: '免費線上 7/8 七八拍鼓點伴奏（前衛搖滾奇數拍練習）',
    enH1: '7/8 Odd-Meter Drum Loop & Prog Backing Track',
    zhH1: '7/8 七八拍前衛律動鼓點伴奏與練速工具',
    enLead: 'Work on asymmetric 7/8 phrasing without opening a DAW. Switch between Verse and Chorus, edit any step (Rest, Ghost, Norm, Accent), climb tempo with Speed Trainer, and export .MID or .WAV.',
    zhLead: '不用開 DAW 自己編鼓，打開就能跟著 7/8 非對稱奇數拍練。支援點擊改每一格的鬼音與重音、漸進加速練習，也能直接匯出 MIDI 或 WAV。',
    enUse: 'Progressive rock, math rock, fusion riffs, and getting comfortable with 2+2+3 / 3+2+2 groupings.',
    zhUse: '前衛搖滾、數學搖滾、Fusion 樂句練習與培養奇數拍重音手感。'
  },
  {
    slug: '6-8-ballad-drum-beat',
    grooveId: 'slow-68',
    kit: 'brush',
    bpm: 72,
    enTitle: 'Free 6/8 Acoustic Ballad Drum Beat Online — Slow Brush & Folk Loop',
    zhTitle: '免費線上 6/8 六八拍抒情鼓點（輕刷鼓與木吉他慢歌伴奏）',
    enH1: '6/8 Slow Ballad Drum Backing Track (Brush & Acoustic)',
    zhH1: '6/8 六八拍抒情慢歌鼓點伴奏台',
    enLead: 'Gentle 6/8 sway suited to acoustic ballads and slow blues. Move smoothly between quiet Verse brush sweeps and a fuller Chorus with a single key or tap.',
    zhLead: '溫柔搖曳的 6/8 拍抒情慢歌鼓點，主歌留白給人聲與木吉他、副歌按一下就能把張力拉起來，免登入也沒有廣告。',
    enUse: 'Slow 6/8 pop and folk ballads, bluesy acoustic progressions, and vocal-guitar dynamics practice.',
    zhUse: '六八拍華語／西洋抒情慢歌、藍調木吉他分解和弦與彈唱強弱練習。'
  },
  {
    slug: '3-4-waltz-drum-beat',
    grooveId: 'waltz-34',
    kit: 'brush',
    bpm: 96,
    enTitle: 'Free 3/4 Waltz Drum Machine Online — Acoustic Brush & Cajon Loop',
    zhTitle: '免費線上 3/4 三拍圓舞曲鼓點機（民謠與抒情三拍伴奏）',
    enH1: '3/4 Acoustic Waltz Drum Loop & Backing Track',
    zhH1: '3/4 三四拍民謠圓舞曲鼓點伴奏',
    enLead: 'A natural acoustic 3/4 waltz pulse built from real CC0 Brush and Cajon samples—easier to groove with than a stiff 1-2-3 click.',
    zhLead: '用原聲輕刷鼓或木箱鼓取代單調的 1-2-3 節拍器，幫三拍民謠和圓舞曲多留一點自然呼吸感。',
    enUse: 'Folk waltzes, acoustic pop 3/4 songs, ukulele and guitar sing-alongs, and phrasing practice.',
    zhUse: '三拍民謠彈唱、烏克麗麗／吉他伴奏與三拍子律動練習。'
  },
  {
    slug: 'bossa-nova-drum-loop',
    grooveId: 'bossa-breeze',
    kit: 'cajon',
    bpm: 112,
    enTitle: 'Free Bossa Nova Drum Loop Online — Warm Rim & Brush Backing Track',
    zhTitle: '免費線上 Bossa Nova 鼓點循環（木箱鼓與輕刷鼓伴奏）',
    enH1: 'Bossa Nova Acoustic Drum Backing Track (Browser)',
    zhH1: '免費線上 Bossa Nova 輕快原聲鼓伴奏',
    enLead: 'Laid-back Bossa Nova rim clicks and shaker pocket with real Cajon and Brush kits—playable offline in your browser with no ads.',
    zhLead: '輕鬆的 Bossa Nova 邊擊與沙鈴律動，可以隨時在木箱鼓和輕刷鼓之間切換，免安裝也沒有廣告。',
    enUse: 'Nylon-string guitar, jazz standards, café-style acoustic sets, and syncopated chord comping.',
    zhUse: '尼龍弦吉他、爵士標準曲、咖啡廳不插電演出與切分和弦練習。'
  },
  {
    slug: 'jazz-brush-swing',
    grooveId: 'jazz-ride-swing',
    kit: 'brush',
    bpm: 124,
    enTitle: 'Free Jazz Swing & Brush Drum Backing Track Online (Adjustable Swing)',
    zhTitle: '免費線上爵士 Swing 搖擺鼓點伴奏（輕刷鼓・可調搖擺度）',
    enH1: 'Jazz Ride & Brush Swing Drum Backing Track',
    zhH1: '免費線上爵士 Swing 搖擺輕刷鼓伴奏',
    enLead: 'Natural jazz swing feel with an adjustable Swing slider, 4-lane mixer (Kick, Snare, Hat, Perc), and Speed Trainer to bring standards up to tempo.',
    zhLead: '自然的爵士 Ride 與輕刷鼓伴奏，附搖擺度微調、四軌獨立混音和漸進加速練速功能。',
    enUse: 'Jazz guitar and piano comping, II-V-I improvisation, walking bass practice, and swing timing.',
    zhUse: '爵士吉他／鋼琴 Comping、II-V-I 即興練習、Walking Bass 與搖擺律動練習。'
  },
  {
    slug: 'city-pop-funk-drum-loop',
    grooveId: 'city-pop-funk',
    kit: 'folk',
    bpm: 112,
    enTitle: 'Free City Pop & 16-Beat Funk Drum Loop Online (Browser Drum Machine)',
    zhTitle: '免費線上 City Pop 與 16 分 Funk 鼓點伴奏機',
    enH1: 'City Pop & 16-Beat Funk Drum Backing Track',
    zhH1: '都會 City Pop / 16 分 Funk 律動鼓點伴奏',
    enLead: 'Crisp 16th-note hi-hat pocket and snare ghost notes suited to City Pop, Funk guitar strumming, and slap bass practice—export 8-bar MIDI or WAV anytime.',
    zhLead: '俐落的 16 分音符 Hi-Hat 和小鼓鬼音律動，很適合練 City Pop、Funk 電吉他切音和貝斯，隨時都能匯出 MIDI 或 WAV。',
    enUse: '16th-note funk guitar comping, City Pop chord progressions, and bassline pocket drills.',
    zhUse: 'Funk 電吉他切音、City Pop 和弦進行、Slap Bass 律動練習。'
  },
  {
    slug: 'lofi-boombap-drum-machine',
    grooveId: 'lofi-boombap',
    kit: 'tape',
    bpm: 84,
    enTitle: 'Free Lo-Fi Boom-Bap Tape Drum Machine Online (Export WAV & MIDI)',
    zhTitle: '免費線上 Lo-Fi Boom-Bap 復古茶巾鼓機（可匯出 WAV / MIDI）',
    enH1: 'Lo-Fi Boom-Bap Dead-Tape Drum Machine',
    zhH1: '復古茶巾鼓 Lo-Fi Boom-Bap 線上伴奏機',
    enLead: 'Warm, dry dead-tape boom-bap groove with adjustable swing, room sound, and stereo .WAV / GM .MID export right from your browser.',
    zhLead: '乾爽溫暖的復古茶巾鼓 Boom-Bap 律動，可以調搖擺手感和空間殘響，也能直接在瀏覽器匯出立體聲 WAV 和 MIDI。',
    enUse: 'Lo-Fi guitar chords, Rhodes or electric piano jamming, songwriting sketches, and quick WAV loops.',
    zhUse: 'Lo-Fi 吉他和弦即興、電鋼琴伴奏、寫歌草稿與快速匯出鼓組循環。'
  },
  {
    slug: 'reggae-one-drop-beat',
    grooveId: 'reggae-onedrop',
    kit: 'tape',
    bpm: 82,
    enTitle: 'Free Reggae One-Drop Drum Loop Online (With 1↔3 Phase Flip)',
    zhTitle: '免費線上雷鬼 One-Drop 鼓點伴奏（支援 1↔3 反拍對調）',
    enH1: 'Reggae One-Drop Drum Backing Track',
    zhH1: '慵懶雷鬼 One-Drop 鼓點伴奏台',
    enLead: 'Classic laid-back Reggae One-Drop groove with rim-click backbeat and a 1↔3 phase flip button so off-beat skank chords line right up.',
    zhLead: '經典慵懶的雷鬼 One-Drop 節奏，內建「對調 1↔3」按鈕，吉他反拍切音馬上對上。',
    enUse: 'Reggae off-beat guitar skank, dub basslines, and relaxed acoustic island grooves.',
    zhUse: '雷鬼反拍吉他切音、Dub 貝斯練習與海島風不插電改編。'
  },
  {
    slug: 'jrock-punk-drum-track',
    grooveId: 'fast-jrock-punk',
    kit: 'arena',
    bpm: 164,
    enTitle: 'Free Fast J-Rock & Punk Drum Backing Track Online (Speed Trainer)',
    zhTitle: '免費線上日搖 J-Rock 與龐克高速鼓點伴奏（含漸進練速）',
    enH1: 'Fast J-Rock & Punk Drum Backing Track (142–184 BPM)',
    zhH1: '疾走 J-Rock / 龐克高速鼓點伴奏與練速',
    enLead: 'Punchy Arena Rock kit driving 142–184 BPM J-Rock and Pop-Punk grooves. Use Speed Trainer to start at 130 BPM and step up +2 BPM every 4 bars.',
    zhLead: '衝勁夠足的現場 Arena 搖滾套鼓，適合練 142–184 BPM 日搖和龐克高速刷弦，搭「漸進加速練習」可以從慢速穩穩練回原速。',
    enUse: 'Fast downpicking, J-Rock and anime guitar covers, Pop-Punk riffs, and endurance speed drills.',
    zhUse: '日搖／動漫歌吉他翻彈、高速下撥與耐力漸進加速練習。'
  }
];

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function renderPresetPage(p, g, kitMeta, lang, allPages) {
  const isEn = lang === 'en';
  const urlEn = `${SITE}/drum-beats/${p.slug}/`;
  const urlZh = `${SITE}/zh/drum-beats/${p.slug}/`;
  const selfUrl = isEn ? urlEn : urlZh;
  const altUrl = isEn ? urlZh : urlEn;
  const launchUrl = `/nodrummer/?g=${encodeURIComponent(p.grooveId)}&bpm=${p.bpm}&k=${encodeURIComponent(p.kit)}&lang=${isEn ? 'en' : 'zh'}`;
  const kitLabel = isEn ? (kitMeta[p.kit]?.en || p.kit) : (kitMeta[p.kit]?.zh || p.kit);
  const bpmMin = g?.bpmRange?.[0] ?? 60;
  const bpmMax = g?.bpmRange?.[1] ?? 160;
  const meter = g?.meter || '4/4';
  const grooveName = isEn ? (g?.name?.en || p.grooveId) : (g?.name?.['zh-Hant'] || p.grooveId);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `Pocket Drummer (NoDrummer) — ${isEn ? p.enH1 : p.zhH1}`,
        alternateName: ['Pocket Drummer', 'NoDrummer', '鼓手沒來'],
        url: selfUrl,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Web, iOS, Android (PWA)',
        isAccessibleForFree: true,
        inLanguage: isEn ? 'en' : 'zh-Hant',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        description: isEn ? p.enLead : p.zhLead
      },
      {
        '@type': 'FAQPage',
        mainEntity: isEn ? [
          {
            '@type': 'Question',
            name: 'Does Pocket Drummer (NoDrummer) upload my microphone audio to a server?',
            acceptedAnswer: { '@type': 'Answer', text: 'No. Beat tracking (ONNX Beat This! + BeatNet via WebAssembly, ~15 MB cached offline after your first visit) and echo cancellation run right inside your browser—no audio uploads, no login, and no cookies.' }
          },
          {
            '@type': 'Question',
            name: 'What if I practice with Bluetooth headphones like AirPods?',
            acceptedAnswer: { '@type': 'Answer', text: 'Bluetooth headphones add 150–250 ms of hardware lag. For the tightest live mic sync, speakers or wired headphones work best; if you wear Bluetooth headphones, run Latency Cal → 8-Tap Cal inside Pocket Drummer to compensate in about 5 seconds.' }
          },
          {
            '@type': 'Question',
            name: 'What happens if I play a free-tempo (rubato) acoustic ballad?',
            acceptedAnswer: { '@type': 'Answer', text: 'When tempo breathes too freely for a steady drum grid, Pocket Drummer holds back instead of guessing wildly—you can tap 4 beats (T) anytime to set the pace yourself.' }
          }
        ] : [
          {
            '@type': 'Question',
            name: 'Pocket Drummer（NoDrummer / 鼓手沒來）會把我的麥克風錄音上傳到伺服器嗎？',
            acceptedAnswer: { '@type': 'Answer', text: '不會。抓拍模型（Beat This! ONNX + BeatNet，約 15MB 第一次載入後會存在瀏覽器裡）和消回音演算法都在你的裝置裡跑，音訊不上傳，也不用登入或存 Cookie。' }
          },
          {
            '@type': 'Question',
            name: '戴 AirPods 或藍牙耳機練習時，覺得鼓聲慢半拍怎麼辦？',
            acceptedAnswer: { '@type': 'Answer', text: '藍牙耳機本身會有 150–250ms 硬體延遲。即時聽歌跟拍建議先用喇叭或有線耳機；如果戴藍牙耳機，到控台的「延遲校準 → 聽拍敲 8 下」，花 5 秒就能幫你補償。' }
          },
          {
            '@type': 'Question',
            name: '如果我彈的是自由節奏（Rubato）抒情歌，抓不到怎麼辦？',
            acceptedAnswer: { '@type': 'Answer', text: '節奏收放太自由時，Pocket Drummer 會先暫停、不硬配鼓免得打亂你；這時候直接敲 4 下（快速鍵 T）就能自己定速開打。' }
          }
        ]
      }
    ]
  };

  const siblings = allPages.filter(o => o.slug !== p.slug).slice(0, 8).map(o =>
    `<a class="btn" href="${isEn ? '/drum-beats/' : '/zh/drum-beats/'}${o.slug}/">${esc(isEn ? o.enH1.replace(/ & .*| \(.*/g, '') : o.zhH1.replace(/與.*|（.*/g, ''))}</a>`
  ).join('\n          ');

  return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'zh-Hant'}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://ohwhatif.goatcounter.com; font-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none';">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <title>${esc(isEn ? p.enTitle : p.zhTitle)} | OhWhatIf</title>
  <meta name="description" content="${esc(isEn ? p.enLead : p.zhLead)}">
  <link rel="canonical" href="${selfUrl}">
  <link rel="alternate" hreflang="en" href="${urlEn}">
  <link rel="alternate" hreflang="zh-Hant" href="${urlZh}">
  <link rel="alternate" hreflang="x-default" href="${urlEn}">
  <link rel="icon" type="image/svg+xml" href="/nodrummer/favicon.svg?v=35.0">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(isEn ? p.enTitle : p.zhTitle)}">
  <meta property="og:description" content="${esc(isEn ? p.enLead : p.zhLead)}">
  <meta property="og:url" content="${selfUrl}">
  <meta property="og:image" content="${SITE}/nodrummer/og-image.png?v=35.0">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${SITE}/nodrummer/og-image.png?v=35.0">
  <link rel="stylesheet" href="/aurora-pages.css">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <a class="brand" href="/"><img src="/favicon.svg" alt="" width="24" height="24"><span>OhWhatIf</span></a>
      <nav class="top-nav" aria-label="${isEn ? 'Primary navigation' : '主導覽'}">
        <a href="${launchUrl}">${isEn ? 'Open Pocket Drummer' : '開啟 Pocket Drummer'}</a>
        <a href="${isEn ? '/aurora-tonight/' : '/zh/aurora-tonight/'}">${isEn ? 'Nordic Aurora Radar' : '極光即時雷達'}</a>
        <a class="lang-pill" href="${altUrl}">${isEn ? '繁體中文' : 'English'}</a>
      </nav>
    </header>
    <main>
      <section class="hero">
        <div class="kicker"><span class="dot" aria-hidden="true"></span>${esc(meter)} · ${p.bpm} BPM · ${esc(kitLabel)} · ${isEn ? 'Runs in Browser · No Login' : '瀏覽器直接跑 · 免登入'}</div>
        <h1>${esc(isEn ? p.enH1 : p.zhH1)}</h1>
        <p class="lead">${esc(isEn ? p.enLead : p.zhLead)}</p>
        <div class="cta-row">
          <a class="btn btn-primary" href="${launchUrl}">${isEn ? `Open ${grooveName} (${p.bpm} BPM) →` : `直接開啟「${grooveName}」（${p.bpm} BPM）→`}</a>
          <a class="btn" href="/nodrummer/?lang=${isEn ? 'en' : 'zh'}">${isEn ? 'Browse All 27 Grooves & 7 Kits' : '看全部 27 種曲風與 7 組鼓'}</a>
        </div>
        <div class="kpi-grid">
          <div class="kpi"><span>${isEn ? 'Preset Groove' : '預設曲風'}</span><strong>${esc(grooveName)}</strong><small>${esc(meter)} · ${bpmMin}–${bpmMax} BPM</small></div>
          <div class="kpi"><span>${isEn ? 'Acoustic Kit (CC0)' : '原聲鼓組（CC0 實錄）'}</span><strong>${esc(kitLabel)}</strong><small>${isEn ? '25 phase-aligned studio samples' : '25 組真實原聲鼓取樣'}</small></div>
          <div class="kpi"><span>${isEn ? 'Live Controls' : '現場段落切換'}</span><strong>1 · 2 · F · E</strong><small>${isEn ? 'Verse · Chorus · Fill · End + Pedal' : '主歌・副歌・過門・收尾＋踏板'}</small></div>
          <div class="kpi"><span>${isEn ? 'Export & Practice' : '練習與匯出'}</span><strong>.MID · .WAV</strong><small>${isEn ? 'Speed Trainer + Pitch-Keep Track' : '漸進練速＋保調匯入原曲'}</small></div>
        </div>
      </section>

      <section class="card">
        <h2>${isEn ? 'Good To Know Before You Play' : '適合怎麼用・幾個實話提醒'}</h2>
        <p><strong>${isEn ? 'Best for:' : '最適合：'}</strong> ${esc(isEn ? p.enUse : p.zhUse)}</p>
        <ul>
          <li><strong>${isEn ? 'Play right away while the beat tracker loads:' : '不用等載入就能先開打：'}</strong> ${isEn ? 'Your first visit saves ~15 MB of offline beat-tracking models in the browser. While that loads, Play and Tap Tempo (T) work right away.' : '第一次打開會先把約 15MB 的離線抓拍模型存進瀏覽器，載入時一樣可以直接播鼓或敲拍（T）定速。'}</li>
          <li><strong>${isEn ? 'Bluetooth headphones tip:' : '藍牙耳機提醒：'}</strong> ${isEn ? 'Bluetooth adds 150–250 ms of lag. Use speakers or wired headphones for live mic tracking, or run Latency Cal → 8-Tap Cal (5s) for tighter Bluetooth sync.' : 'AirPods 等藍牙耳機有 150–250ms 硬體延遲；即時聽歌跟拍建議用喇叭或有線耳機，或用控台的「聽拍敲 8 下」花 5 秒校準。'}</li>
          <li><strong>${isEn ? 'Free-tempo (rubato) songs:' : '自由節奏先不硬配鼓：'}</strong> ${isEn ? 'On rubato ballads where a rigid drum grid would fight your phrasing, Pocket Drummer holds back instead of guessing wildly—tap 4 beats anytime to set the tempo yourself.' : '遇到速度收放很自由的抒情段落，抓不準時會先暫停、不硬配鼓打亂你；直接敲 4 下就能自己定速。'}</li>
        </ul>
      </section>

      <section class="card">
        <h2>${isEn ? 'More Free Acoustic Drum Presets' : '更多免費線上原聲鼓點'}</h2>
        <div class="cta-row">
          ${siblings}
        </div>
      </section>
    </main>
    <footer class="site-foot">
      <div class="foot-links">
        <a href="/">OhWhatIf Studio</a>
        <a href="/nodrummer/?lang=${isEn ? 'en' : 'zh'}">Pocket Drummer (NoDrummer)</a>
        <a href="${isEn ? '/aurora-tonight/' : '/zh/aurora-tonight/'}">${isEn ? 'Nordic Aurora Radar' : '極光即時雷達'}</a>
        <a href="/nodrummer/llms.txt">/nodrummer/llms.txt</a>
      </div>
      <span>© 2026 OhWhatIf · ${isEn ? 'No Cookies · Audio Stays on Your Device · Beat This! (MIT) · BeatNet (CC BY 4.0) · VCSL (CC0)' : '不存 Cookie · 音訊留在你的裝置裡，不上傳 · 開源授權取樣'}</span>
    </footer>
  </div>
  <img class="gc-pixel" src="https://ohwhatif.goatcounter.com/count?p=${isEn ? '/drum-beats/' : '/zh/drum-beats/'}${p.slug}/&amp;t=PocketDrummer+${encodeURIComponent(p.slug)}" alt="" width="1" height="1" referrerpolicy="no-referrer">
</body>
</html>
`;
}

async function run() {
  const publish = process.argv.includes('--publish');
  const pingIndexNow = process.argv.includes('--ping-indexnow');
  const outArgIdx = process.argv.indexOf('--out');
  const outRoot = publish
    ? ROOT
    : (outArgIdx !== -1 && process.argv[outArgIdx + 1] ? path.resolve(process.argv[outArgIdx + 1]) : '/tmp/nodrummer-seo-preview');

  const { byId, kitMeta } = loadNodrummerCatalog();
  let written = 0;

  for (const p of PRESET_PAGES) {
    const g = byId.get(p.grooveId);
    if (!g) throw new Error(`Groove ID not found in nodrummer/grooves.js: ${p.grooveId}`);
    for (const lang of ['en', 'zh']) {
      const dir = lang === 'en'
        ? path.join(outRoot, 'drum-beats', p.slug)
        : path.join(outRoot, 'zh', 'drum-beats', p.slug);
      fs.mkdirSync(dir, { recursive: true });
      const html = renderPresetPage(p, g, kitMeta, lang, PRESET_PAGES);
      fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
      written += 1;
    }
  }

  console.log(`[build-nodrummer-seo] Generated ${written} pure-language EN/ZH preset pages into ${outRoot} (publish=${publish}).`);

  if (!publish) {
    console.log('[build-nodrummer-seo] Option B dry-run complete: robots.txt and nodrummer/index.html (noindex) left untouched.');
    return;
  }

  const isoDate = new Date().toISOString().slice(0, 10);

  // 1. Unlock robots.txt
  const robotsPath = path.join(ROOT, 'robots.txt');
  const robots = fs.readFileSync(robotsPath, 'utf8').replace(/^Disallow:\s*\/nodrummer\/\r?\n/m, '');
  fs.writeFileSync(robotsPath, robots, 'utf8');

  // 2. Ensure nodrummer/index.html is indexable
  const ndHtmlPath = path.join(ROOT, 'nodrummer', 'index.html');
  const ndHtml = fs.readFileSync(ndHtmlPath, 'utf8')
    .replace(/<meta name="robots" content="noindex,\s*nofollow">/i, '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">');
  fs.writeFileSync(ndHtmlPath, ndHtml, 'utf8');

  // 3. Generate dedicated nodrummer/sitemap.xml (25 URLs with hreflang, independent of 3-hourly Aurora workflow!)
  const presetBlocks = PRESET_PAGES.flatMap(p => {
    const enU = `${SITE}/drum-beats/${p.slug}/`;
    const zhU = `${SITE}/zh/drum-beats/${p.slug}/`;
    return [
      `  <url>
    <loc>${enU}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${enU}"/>
    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${zhU}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${enU}"/>
    <lastmod>${isoDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.85</priority>
  </url>`,
      `  <url>
    <loc>${zhU}</loc>
    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${zhU}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${enU}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${enU}"/>
    <lastmod>${isoDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.85</priority>
  </url>`
    ];
  }).join('\n');

  const nodrummerSitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${APP_URL}</loc>
    <lastmod>${isoDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.95</priority>
  </url>
${presetBlocks}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, 'nodrummer', 'sitemap.xml'), nodrummerSitemap, 'utf8');

  // 4. Register nodrummer/sitemap.xml inside top-level sitemap.xml
  const sitemapIndexPath = path.join(ROOT, 'sitemap.xml');
  const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${SITE}/sitemap-home.xml</loc>
    <lastmod>${isoDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE}/nordic-aurora-radar/sitemap.xml</loc>
    <lastmod>${isoDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${SITE}/nodrummer/sitemap.xml</loc>
    <lastmod>${isoDate}</lastmod>
  </sitemap>
</sitemapindex>
`;
  fs.writeFileSync(sitemapIndexPath, sitemapIndex, 'utf8');

  // 5. Generate dedicated nodrummer/llms.txt for AI Search Engines (GEO)
  const llmsLines = PRESET_PAGES.map(p =>
    `- [${p.enH1}](${SITE}/drum-beats/${p.slug}/) / [${p.zhH1}](${SITE}/zh/drum-beats/${p.slug}/)`
  ).join('\n');
  const nodrummerLlms = `# Pocket Drummer (NoDrummer｜鼓手沒來)

> Free offline live drummer and acoustic drum companion by OhWhatIf. Runs right in your browser on phone, tablet, and desktop—no audio uploads, no cookies, no login.

## Live App & Core Capabilities

- **Live App**: [https://ohwhatif.com/nodrummer/](https://ohwhatif.com/nodrummer/)
- **Offline Beat Tracking**: Runs ONNX WASM Beat This! (MIT) + BeatNet (CC BY 4.0) + hybrid PBFDAF/Wiener acoustic echo cancellation right inside your browser—microphone audio and tracks never leave your device.
- **27 Musical Grooves**: Covers 4/4, 3/4, 6/8, 5/4 (Take Five), and 7/8 (Prog) across Acoustic Folk, Pop/Rock, Jazz/Latin, 808/Hip-Hop, and Zen/Odd-Meter styles.
- **7 Real CC0 & Studio Drum Kits**: Cajon, Brush, Folk Kit, Dead Tape, 808 Modern, Arena Rock, and Zen Oriental (25 phase-aligned VCSL CC0 acoustic samples).
- **Feel & Grid Stage Modes**: Defaults to an intuitive 1-2-3-4 beat pulse stage (tap 4 beats anywhere on stage to set tempo and start playing) with a switch to an editable 4-lane 16-step grid.
- **5 Cross-Polarity Themes**: Calfskin Studio, Field & 808, Blue Note, Studio Green, and Warm Tube—automatically following your active kit and groove (with late-night darkroom protection) or manually chosen.
- **7-Inch Vinyl Groove Card & Sharing**: Export any groove (including your custom step edits) as a 1:1 or 9:16 7-inch vinyl center-label PNG rendered right in your browser, or copy a compact shareable URL.
- **Follow Any Song Workflow**: Mobile Background Mix (ambient audio session), imported backing track player with pitch preservation + Mute Track toggle, and Desktop Chromium direct Tab Audio follow so drums keep playing even when you pause the original song.
- **Practice & Studio Tools**: Verse / Chorus / Fill / End performance controls (plus Bluetooth foot-pedal support), 4-lane mixer, Swing & Room sliders, Speed Trainer, Latency Calibration (Auto-Cal & 8-Tap), 100-song local Setlist, live jam recorder, and GM \`.MID\` / stereo \`.WAV\` export.

## Preset Drum Backing Tracks & Tools (EN / 繁體中文)

${llmsLines}

## Technical & Privacy Notes

- Runs entirely client-side in your browser; no audio uploads, no login, no cookies.
- Sitemap: [https://ohwhatif.com/nodrummer/sitemap.xml](https://ohwhatif.com/nodrummer/sitemap.xml)
- Studio Index: [https://ohwhatif.com/llms.txt](https://ohwhatif.com/llms.txt)
`;
  fs.writeFileSync(path.join(ROOT, 'nodrummer', 'llms.txt'), nodrummerLlms, 'utf8');
  console.log('[build-nodrummer-seo] Wrote nodrummer/sitemap.xml (25 URLs), nodrummer/llms.txt, updated sitemap.xml & robots.txt.');

  if (pingIndexNow) {
    const urls = [
      `${SITE}/`,
      `${SITE}/llms.txt`,
      `${SITE}/nodrummer/llms.txt`,
      APP_URL,
      ...PRESET_PAGES.flatMap(p => [`${SITE}/drum-beats/${p.slug}/`, `${SITE}/zh/drum-beats/${p.slug}/`])
    ];
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: 'ohwhatif.com',
        key: INDEXNOW_KEY,
        keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
        urlList: urls
      })
    });
    console.log(`[build-nodrummer-seo] IndexNow ping (${urls.length} URLs): HTTP ${res.status}`);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
