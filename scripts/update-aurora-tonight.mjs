/**
 * Automated Live Aurora Forecast Static Pre-Renderer for OhWhatIf (SEO & AI Search / GEO)
 *
 * Fetches real-time NOAA SWPC space weather (1m Kp, L1 solar wind Bz/speed/density, 3-day Kp forecast)
 * and Open-Meteo layered clouds (low/mid/high/total) for 15 major aurora destinations in a single batch call.
 *
 * Generates statically pre-rendered pure-language HTML pages with zero JS loading placeholders:
 *   - /aurora-tonight/index.html        (English, <html lang="en">)
 *   - /zh/aurora-tonight/index.html     (Traditional Chinese, <html lang="zh-Hant">)
 *   - /aurora-tonight/latest.json       (Machine-readable live JSON snapshot)
 *   - /llms-live.txt                    (Plain-text live briefing for AI search crawlers)
 *   - Updates sitemap-home.xml & sitemap.xml lastmod dates
 *
 * Zero external npm dependencies (Node 22 native fetch).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://ohwhatif.com';
const RADAR_BASE = `${SITE}/nordic-aurora-radar`;
const INDEXNOW_KEY = '4f9b2c8e1a6d4370b5c9e2f8a1d3076e';

const CITIES = [
  { slug: 'tromso', en: 'Tromsø', zh: '特羅姆瑟', countryEn: 'Norway', countryZh: '挪威', lat: 69.6492, lon: 18.9553, magLat: 67.0, neededKp: 0.5, tzOffset: 1, backupEn: 'Skibotn (SE, 118 km rain shadow)', backupZh: '往東南 Skibotn（118 km 雨影區）' },
  { slug: 'lofoten', en: 'Lofoten Islands', zh: '羅浮敦群島', countryEn: 'Norway', countryZh: '挪威', lat: 68.2342, lon: 14.5683, magLat: 65.8, neededKp: 1.0, tzOffset: 1, backupEn: 'Gimsøy / Svolvær along E10', backupZh: '沿 E10 往 Gimsøy 或 Svolvær' },
  { slug: 'alta', en: 'Alta', zh: '阿爾塔', countryEn: 'Norway', countryZh: '挪威', lat: 69.9689, lon: 23.2716, magLat: 67.3, neededKp: 0.5, tzOffset: 1, backupEn: 'Inland Kautokeino / Finnmark plateau', backupZh: '往南 Kautokeino 乾燥高原' },
  { slug: 'abisko', en: 'Abisko', zh: '阿比斯庫', countryEn: 'Sweden', countryZh: '瑞典', lat: 68.3495, lon: 18.8312, magLat: 65.7, neededKp: 1.0, tzOffset: 1, backupEn: 'Lake Torneträsk Blue Hole', backupZh: '托納湖畔「藍洞」晴空微氣候' },
  { slug: 'rovaniemi', en: 'Rovaniemi', zh: '羅瓦涅米', countryEn: 'Finland', countryZh: '芬蘭', lat: 66.5039, lon: 25.7294, magLat: 63.7, neededKp: 1.8, tzOffset: 2, backupEn: 'Olkkajärvi / Ranua (15–30 min N)', backupZh: '往北 Olkkajärvi 或 Ranua 暗空湖畔' },
  { slug: 'levi', en: 'Levi', zh: '萊維', countryEn: 'Finland', countryZh: '芬蘭', lat: 67.8040, lon: 24.8080, magLat: 65.0, neededKp: 1.3, tzOffset: 2, backupEn: 'Lake Immeljärvi / Muonio', backupZh: 'Immeljärvi 湖或往西 Muonio' },
  { slug: 'saariselka', en: 'Saariselkä', zh: '薩利色爾卡', countryEn: 'Finland', countryZh: '芬蘭', lat: 68.4197, lon: 27.4106, magLat: 65.6, neededKp: 1.0, tzOffset: 2, backupEn: 'Kaunispää summit / Inari (E75 N)', backupZh: 'Kaunispää 山頂或往北 Inari' },
  { slug: 'reykjavik', en: 'Reykjavík', zh: '雷克雅維克', countryEn: 'Iceland', countryZh: '冰島', lat: 64.1466, lon: -21.9426, magLat: 64.5, neededKp: 1.5, tzOffset: 0, backupEn: 'Þingvellir / Borgarnes / Reykjanes', backupZh: '辛格韋德利、Borgarnes 或雷克雅內斯半島' },
  { slug: 'akureyri', en: 'Akureyri', zh: '阿克雷里', countryEn: 'Iceland', countryZh: '冰島', lat: 65.6885, lon: -18.1262, magLat: 65.6, neededKp: 1.0, tzOffset: 0, backupEn: 'Goðafoss / Lake Mývatn (East)', backupZh: '往東眾神瀑布或米湖暗空走廊' },
  { slug: 'vik', en: 'Vík í Mýrdal', zh: '冰島維克', countryEn: 'Iceland', countryZh: '冰島', lat: 63.4186, lon: -19.0060, magLat: 63.6, neededKp: 1.8, tzOffset: 0, backupEn: 'Kirkjubæjarklaustur (E) / Skógar (W)', backupZh: '沿一號公路往東 Kirkjubæjarklaustur 或往西 Skógar' },
  { slug: 'fairbanks', en: 'Fairbanks', zh: '費爾班克斯', countryEn: 'Alaska, USA', countryZh: '美國阿拉斯加', lat: 64.8378, lon: -147.7164, magLat: 65.4, neededKp: 1.2, tzOffset: -9, backupEn: 'Cleary Summit / Murphy Dome', backupZh: 'Cleary Summit 或 Murphy Dome 高地' },
  { slug: 'anchorage', en: 'Anchorage', zh: '安克拉治', countryEn: 'Alaska, USA', countryZh: '美國阿拉斯加', lat: 61.2181, lon: -149.9003, magLat: 61.5, neededKp: 2.8, tzOffset: -9, backupEn: 'Eklutna / Palmer (Glenn Hwy N)', backupZh: '沿 Glenn Hwy 往北 Eklutna 或 Palmer' },
  { slug: 'yellowknife', en: 'Yellowknife', zh: '黃刀鎮', countryEn: 'Canada', countryZh: '加拿大', lat: 62.4540, lon: -114.3718, magLat: 68.5, neededKp: 0.5, tzOffset: -7, backupEn: 'Ingraham Trail (E) / Hwy 3 (W)', backupZh: 'Ingraham Trail 湖畔或 3 號公路' },
  { slug: 'banff', en: 'Banff', zh: '班夫', countryEn: 'Canada', countryZh: '加拿大', lat: 51.1784, lon: -115.5708, magLat: 57.5, neededKp: 4.2, tzOffset: -7, backupEn: 'Lake Minnewanka / Canmore (E)', backupZh: 'Minnewanka 湖或往東 Canmore 山麓' },
  { slug: 'queenstown', en: 'Queenstown', zh: '皇后鎮', countryEn: 'New Zealand', countryZh: '紐西蘭', lat: -45.0312, lon: 168.6626, magLat: 52.0, neededKp: 5.5, tzOffset: 13, backupEn: 'South-facing Lake Wakatipu / Tekapo', backupZh: '面南湖岸或 Lake Tekapo 暗空區' }
];

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

async function fetchJson(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'OhWhatIf-Aurora-SEO-Bot/1.0 (https://ohwhatif.com)' }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Astronomical solar elevation in degrees (low-error NOAA approximation, <= 0.05 deg).
 */
function solarElevationDeg(date, latDeg, lonDeg) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - start) / 86400000;
  const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (date.getUTCHours() - 12) / 24);
  const eqTime = 229.18 * (
    0.000075 +
    0.001868 * Math.cos(gamma) -
    0.032077 * Math.sin(gamma) -
    0.014615 * Math.cos(2 * gamma) -
    0.040849 * Math.sin(2 * gamma)
  );
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const timeOffset = eqTime + 4 * lonDeg;
  const tst = date.getUTCHours() * 60 + date.getUTCMinutes() + timeOffset;
  const ha = ((tst / 4) - 180) * rad;
  const lat = latDeg * rad;
  const sinAlt = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  return Math.asin(Math.max(-1, Math.min(1, sinAlt))) / rad;
}

/**
 * Effective cloud attenuation matching layered aurora physics:
 * low clouds block strongly, mid clouds partially, thin high cirrus allows bright arcs through.
 */
function effectiveCloudPct(low, mid, high, total) {
  const l = Number.isFinite(low) ? low : null;
  const m = Number.isFinite(mid) ? mid : null;
  const h = Number.isFinite(high) ? high : null;
  const t = Number.isFinite(total) ? total : null;
  if (l === null && m === null && h === null) return t !== null ? Math.round(t) : 50;
  const trans = (1 - (l ?? 0) * 0.0095) * (1 - (m ?? 0) * 0.0058) * (1 - (h ?? 0) * 0.0022);
  const eff = Math.round((1 - Math.max(0, Math.min(1, trans))) * 100);
  return t !== null ? Math.min(Math.round(t), eff) : eff;
}

/**
 * Transparent 0-99 aurora viewing score combining clear sky, geomagnetic activity, Bz, and solar darkness.
 */
function scoreHour({ magLat, neededKp, effCloud, sunAlt, kp, bz }) {
  if (sunAlt > -6) return { score: 0, darkFactor: 0, isDaylight: true };
  const darkFactor = sunAlt <= -12 ? 1.0 : Math.max(0.15, (-sunAlt - 6) / 6);
  const clearFactor = Math.pow(Math.max(0, 1 - effCloud / 100), 1.15);

  const bzBoost = Number.isFinite(bz) && bz < -2 ? Math.min(1.6, (-bz - 2) * 0.16) : 0;
  const effectiveKp = kp + bzBoost;
  const margin = effectiveKp - neededKp;
  let geoFactor;
  if (margin >= 2.0) geoFactor = 0.96;
  else if (margin >= 0.5) geoFactor = 0.72 + (margin - 0.5) * 0.16;
  else if (margin >= -0.5) geoFactor = 0.45 + (margin + 0.5) * 0.27;
  else if (margin >= -1.5) geoFactor = 0.16 + (margin + 1.5) * 0.29;
  else geoFactor = Math.max(0.03, 0.16 + (margin + 1.5) * 0.08);

  if (magLat >= 64 && effectiveKp >= 1) {
    geoFactor = Math.min(1, geoFactor * 1.08);
  }

  const raw = Math.round(99 * clearFactor * geoFactor * darkFactor);
  return { score: Math.max(0, Math.min(99, raw)), darkFactor, isDaylight: false };
}

function tierInfo(score, isDaylight) {
  if (isDaylight) {
    return {
      cls: 'badge-low',
      en: 'Daylight now',
      zh: '目前白天',
      actionEn: 'Wait for dark hours.',
      actionZh: '目前為白天，請看今晚暗空時段。'
    };
  }
  if (score >= 65) {
    return {
      cls: 'badge-high',
      en: 'High / Go outside',
      zh: '極佳・值得出門',
      actionEn: 'Strong clear-sky viewing window — step outside or head to a dark horizon.',
      actionZh: '晴空與地磁條件俱佳，建議直接到暗空處觀測。'
    };
  }
  if (score >= 40) {
    return {
      cls: 'badge-high',
      en: 'Good chance',
      zh: '適合觀測',
      actionEn: 'Good chance of visible aurora, especially away from city lights.',
      actionZh: '有機會看到極光，建議避開市區光害。'
    };
  }
  if (score >= 18) {
    return {
      cls: 'badge-mid',
      en: 'Possible / Watch clouds',
      zh: '普通・看雲洞',
      actionEn: 'Partial clouds or modest activity — check the 360° clear-sky radar for inland gaps.',
      actionZh: '雲量偏多或活動平靜，建議開 360° 雷達找內陸晴空破口。'
    };
  }
  return {
    cls: 'badge-low',
    en: 'Unlikely / Overcast',
    zh: '偏低・多雲或平靜',
    actionEn: 'Heavy cloud cover or low geomagnetic reach — check nearby rain-shadow backup routes.',
    actionZh: '雲層較厚或地磁活動不足，建議看周邊背風晴空備案。'
  };
}

function formatLocalHour(utcIso, tzOffset) {
  const d = new Date(utcIso.endsWith('Z') ? utcIso : `${utcIso}Z`);
  const localMs = d.getTime() + tzOffset * 3600 * 1000;
  const ld = new Date(localMs);
  const hh = String(ld.getUTCHours()).padStart(2, '0');
  return `~${hh}:00`;
}

async function run() {
  const now = new Date();
  const isoDate = now.toISOString().slice(0, 10);
  const utcStamp = now.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

  const lats = CITIES.map(c => c.lat.toFixed(4)).join(',');
  const lons = CITIES.map(c => c.lon.toFixed(4)).join(',');
  const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,temperature_2m&forecast_days=2&timezone=UTC`;

  const [kp3h, kp1m, mag1m, wind1m, kpForecastRaw, omBatch] = await Promise.all([
    fetchJson('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'),
    fetchJson('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json'),
    fetchJson('https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json'),
    fetchJson('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json'),
    fetchJson('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'),
    fetchJson(omUrl, 15000)
  ]);

  if (!Array.isArray(omBatch) || omBatch.length !== CITIES.length) {
    throw new Error(`Open-Meteo batch response invalid (got ${Array.isArray(omBatch) ? omBatch.length : typeof omBatch})`);
  }

  // Latest official 3h Kp (primary) + 1m Kp cross-check
  let kpNow = 2.0;
  let kpTime = utcStamp;
  if (Array.isArray(kp3h) && kp3h.length) {
    for (let i = kp3h.length - 1; i >= 0; i--) {
      const row = kp3h[i];
      const val = Array.isArray(row) ? Number(row[1]) : Number(row?.Kp ?? row?.kp);
      const tag = Array.isArray(row) ? row[0] : row?.time_tag;
      if (Number.isFinite(val)) {
        kpNow = Number(val.toFixed(1));
        kpTime = `${tag} UTC`;
        break;
      }
    }
  }
  if (Array.isArray(kp1m) && kp1m.length) {
    for (let i = kp1m.length - 1; i >= 0; i--) {
      const val = Number(kp1m[i]?.estimated_kp ?? kp1m[i]?.kp_index);
      if (Number.isFinite(val) && val > 0) {
        kpNow = Number(Math.max(kpNow * 0.7 + val * 0.3, val).toFixed(1));
        break;
      }
    }
  }

  // Latest L1 Solar Wind Bz & Bt
  let bzNow = null;
  let btNow = null;
  if (Array.isArray(mag1m) && mag1m.length) {
    for (let i = mag1m.length - 1; i >= 0; i--) {
      const bz = Number(mag1m[i]?.bz_gsm);
      const bt = Number(mag1m[i]?.bt);
      if (Number.isFinite(bz)) {
        bzNow = Number(bz.toFixed(1));
        btNow = Number.isFinite(bt) ? Number(bt.toFixed(1)) : null;
        break;
      }
    }
  }

  // Latest L1 Solar Wind Speed & Density
  let speedNow = null;
  let densityNow = null;
  if (Array.isArray(wind1m) && wind1m.length) {
    for (let i = wind1m.length - 1; i >= 0; i--) {
      const sp = Number(wind1m[i]?.proton_speed);
      const dn = Number(wind1m[i]?.proton_density);
      if (Number.isFinite(sp) && sp > 100) {
        speedNow = Math.round(sp);
        densityNow = Number.isFinite(dn) ? Number(dn.toFixed(1)) : null;
        break;
      }
    }
  }

  // 24h & 72h Forecast Max Kp from NOAA (supports both object & legacy array rows)
  let kpPeak24h = kpNow;
  let kpPeak72h = kpNow;
  const kpByHour = new Map();
  if (Array.isArray(kpForecastRaw) && kpForecastRaw.length) {
    const nowMs = now.getTime();
    for (let i = 0; i < kpForecastRaw.length; i++) {
      const row = kpForecastRaw[i];
      const rawTag = Array.isArray(row) ? row[0] : row?.time_tag;
      const val = Array.isArray(row) ? Number(row[1]) : Number(row?.kp ?? row?.Kp);
      if (!rawTag || !Number.isFinite(val)) continue;
      const isoTag = String(rawTag).replace(' ', 'T');
      const tMs = Date.parse(isoTag.endsWith('Z') ? isoTag : `${isoTag}Z`);
      if (!Number.isFinite(tMs)) continue;
      const diffH = (tMs - nowMs) / 3600000;
      if (diffH >= -3 && diffH <= 72) {
        kpPeak72h = Math.max(kpPeak72h, val);
        if (diffH <= 24) kpPeak24h = Math.max(kpPeak24h, val);
        kpByHour.set(Math.floor(tMs / 3600000), val);
      }
    }
  }

  function lookupForecastKp(utcIso) {
    const ms = Date.parse(utcIso.endsWith('Z') ? utcIso : `${utcIso}Z`);
    const hr = Math.floor(ms / 3600000);
    for (let d = 0; d <= 3; d++) {
      if (kpByHour.has(hr - d)) return kpByHour.get(hr - d);
      if (kpByHour.has(hr + d)) return kpByHour.get(hr + d);
    }
    return kpNow;
  }

  // Score all 15 cities
  const nowMs = now.getTime();
  const cityResults = CITIES.map((city, idx) => {
    const h = omBatch[idx].hourly;
    const times = h.time || [];
    let currentIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < times.length; i++) {
      const diff = Math.abs(Date.parse(`${times[i]}Z`) - nowMs);
      if (diff < minDiff) { minDiff = diff; currentIdx = i; }
    }

    const curCloudTotal = Math.round(h.cloud_cover?.[currentIdx] ?? 50);
    const curEffCloud = effectiveCloudPct(
      h.cloud_cover_low?.[currentIdx],
      h.cloud_cover_mid?.[currentIdx],
      h.cloud_cover_high?.[currentIdx],
      h.cloud_cover?.[currentIdx]
    );
    const curTemp = Number.isFinite(h.temperature_2m?.[currentIdx]) ? Math.round(h.temperature_2m[currentIdx]) : null;
    const curSun = solarElevationDeg(now, city.lat, city.lon);
    const curScored = scoreHour({
      magLat: city.magLat,
      neededKp: city.neededKp,
      effCloud: curEffCloud,
      sunAlt: curSun,
      kp: kpNow,
      bz: bzNow
    });

    // Next 24h peak dark viewing hour
    let peak = {
      score: -1,
      effCloud: curEffCloud,
      totalCloud: curCloudTotal,
      kp: kpNow,
      timeUtc: times[currentIdx],
      localWindow: formatLocalHour(times[currentIdx], city.tzOffset),
      hasDarkHour: false
    };
    for (let i = currentIdx; i < Math.min(times.length, currentIdx + 24); i++) {
      const dt = new Date(`${times[i]}Z`);
      const sunAlt = solarElevationDeg(dt, city.lat, city.lon);
      if (sunAlt > -6) continue;
      peak.hasDarkHour = true;
      const effC = effectiveCloudPct(
        h.cloud_cover_low?.[i],
        h.cloud_cover_mid?.[i],
        h.cloud_cover_high?.[i],
        h.cloud_cover?.[i]
      );
      const hrKp = lookupForecastKp(times[i]);
      const sc = scoreHour({
        magLat: city.magLat,
        neededKp: city.neededKp,
        effCloud: effC,
        sunAlt,
        kp: hrKp,
        bz: i === currentIdx ? bzNow : null
      });
      if (sc.score > peak.score) {
        peak = {
          score: sc.score,
          effCloud: effC,
          totalCloud: Math.round(h.cloud_cover?.[i] ?? effC),
          kp: hrKp,
          timeUtc: times[i],
          localWindow: formatLocalHour(times[i], city.tzOffset),
          hasDarkHour: true
        };
      }
    }
    if (peak.score < 0) peak.score = 0;

    return {
      ...city,
      now: {
        score: curScored.score,
        isDaylight: curScored.isDaylight,
        effCloud: curEffCloud,
        totalCloud: curCloudTotal,
        clearPct: Math.max(0, 100 - curEffCloud),
        tempC: curTemp,
        tier: tierInfo(curScored.score, curScored.isDaylight)
      },
      tonightPeak: {
        ...peak,
        clearPct: Math.max(0, 100 - peak.effCloud),
        tier: tierInfo(peak.score, !peak.hasDarkHour)
      }
    };
  });

  // Sort copy for leaderboard
  const rankedTonight = [...cityResults].sort((a, b) => b.tonightPeak.score - a.tonightPeak.score || a.tonightPeak.effCloud - b.tonightPeak.effCloud);
  const top3 = rankedTonight.slice(0, 3);
  const best = rankedTonight[0];
  const promisingCount = rankedTonight.filter(c => c.tonightPeak.score >= 40).length;

  const bzStatusEn = bzNow === null ? 'unavailable' : (bzNow <= -4 ? `${bzNow} nT (southward — favorable for substorms)` : (bzNow < 0 ? `${bzNow} nT (mildly southward)` : `+${bzNow} nT (northward — quieter)`));
  const bzStatusZh = bzNow === null ? '暫無即時數值' : (bzNow <= -4 ? `${bzNow} nT（南向，有利極光爆發）` : (bzNow < 0 ? `${bzNow} nT（微南向）` : `+${bzNow} nT（北向，能量較平靜）`));

  const llmSummaryEn = `As of ${utcStamp}, global geomagnetic activity is Kp ${kpNow.toFixed(1)} (24h forecast peak Kp ${kpPeak24h.toFixed(1)}, 72h peak Kp ${kpPeak72h.toFixed(1)}), L1 solar wind Bz is ${bzStatusEn}${speedNow ? `, solar wind speed is ${speedNow} km/s` : ''}. Across 15 major aurora destinations monitored by OhWhatIf Nordic Aurora Radar, ${promisingCount} of 15 cities have a good-to-high tonight viewing window (score >= 40/99). Best tonight forecast: ${best.en}, ${best.countryEn} (peak score ${best.tonightPeak.score}/99, ${best.tonightPeak.clearPct}% effective clear sky around ${best.tonightPeak.localWindow} local time, Kp ${best.tonightPeak.kp.toFixed(1)}). Runner-ups: ${top3[1].en} (${top3[1].tonightPeak.score}/99, ${top3[1].tonightPeak.clearPct}% clear) and ${top3[2].en} (${top3[2].tonightPeak.score}/99, ${top3[2].tonightPeak.clearPct}% clear).`;

  const llmSummaryZh = `截至 ${utcStamp}，全球即時地磁活動為 Kp ${kpNow.toFixed(1)}（未來 24 小時預估最高 Kp ${kpPeak24h.toFixed(1)}、72 小時最高 Kp ${kpPeak72h.toFixed(1)}），L1 太陽風 Bz 為 ${bzStatusZh}${speedNow ? `，太陽風速 ${speedNow} km/s` : ''}。在 OhWhatIf 極光即時雷達監測的 15 座全球極光熱點中，今晚有 ${promisingCount} 座城市達「適合觀測以上」（>= 40/99）。今晚條件最佳：${best.countryZh} ${best.zh}（${best.en}），今晚最佳觀測分數 ${best.tonightPeak.score}/99、有效晴空率 ${best.tonightPeak.clearPct}%、最佳時段約當地 ${best.tonightPeak.localWindow}（預估 Kp ${best.tonightPeak.kp.toFixed(1)}）。其次為 ${top3[1].zh}（${top3[1].tonightPeak.score}/99，晴空 ${top3[1].tonightPeak.clearPct}%）與 ${top3[2].zh}（${top3[2].tonightPeak.score}/99，晴空 ${top3[2].tonightPeak.clearPct}%）。`;

  // 1. Write English page: /aurora-tonight/index.html
  const enRows = rankedTonight.map(c => `
            <tr id="${c.slug}">
              <td><strong><a href="${RADAR_BASE}/spots/${c.slug}/">${esc(c.en)}</a></strong><br/><span style="color:var(--ink-muted);font-size:0.78rem;">${esc(c.countryEn)} · ${c.magLat}° mag</span></td>
              <td><strong>${c.tonightPeak.score}/99</strong><br/><span class="badge ${c.tonightPeak.tier.cls}">${esc(c.tonightPeak.tier.en)}</span></td>
              <td>${c.tonightPeak.clearPct}% clear<br/><span style="color:var(--ink-muted);font-size:0.78rem;">${c.tonightPeak.totalCloud}% total cloud</span></td>
              <td>${esc(c.tonightPeak.localWindow)}<br/><span style="color:var(--ink-muted);font-size:0.78rem;">Kp ${c.tonightPeak.kp.toFixed(1)} (need ${c.neededKp <= 0.5 ? '0–1' : c.neededKp.toFixed(1)})</span></td>
              <td>${c.now.isDaylight ? 'Daylight' : `${c.now.score}/99`} · ${c.now.clearPct}% clear${c.now.tempC !== null ? ` · ${c.now.tempC}°C` : ''}<br/><span style="color:var(--ink-muted);font-size:0.78rem;">Backup: ${esc(c.backupEn)}</span></td>
              <td><a href="${RADAR_BASE}/?lat=${c.lat}&amp;lon=${c.lon}&amp;name=${encodeURIComponent(`${c.countryEn} · ${c.en}`)}&amp;lang=en">Live Radar →</a></td>
            </tr>`).join('');

  const enJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: `Aurora Forecast Tonight (${isoDate}) — Live 15-City Cloud Cover, Kp & Clear-Sky Ranking`,
        url: `${SITE}/aurora-tonight/`,
        inLanguage: 'en',
        dateModified: now.toISOString(),
        description: llmSummaryEn,
        isPartOf: { '@type': 'WebSite', name: 'OhWhatIf', url: `${SITE}/` }
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'Where is the best chance to see the Northern Lights tonight?',
            acceptedAnswer: { '@type': 'Answer', text: llmSummaryEn }
          },
          {
            '@type': 'Question',
            name: 'Can I see the aurora in Tromsø tonight?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: (() => {
                const t = cityResults.find(c => c.slug === 'tromso');
                return `As of ${utcStamp}, Tromsø has a tonight peak aurora score of ${t.tonightPeak.score}/99 (${t.tonightPeak.tier.en}) with ${t.tonightPeak.clearPct}% effective clear sky around ${t.tonightPeak.localWindow} local time and expected Kp ${t.tonightPeak.kp.toFixed(1)}. If coastal clouds block Tromsø island, check the 360° clear-sky radar toward ${t.backupEn}.`;
              })()
            }
          },
          {
            '@type': 'Question',
            name: 'How often is this live aurora forecast updated?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'This static report refreshes automatically every 3 hours from NOAA SWPC and Open-Meteo layered cloud models. For minute-by-minute MET Norway 2.5 km clouds, 14 NOAA SWPC feeds, and live airport METAR laser ceilometers, open the interactive Nordic Aurora Radar.'
            }
          }
        ]
      }
    ]
  };

  const enHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://ohwhatif.goatcounter.com; font-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none';">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <title>Aurora Forecast Tonight (${isoDate}) — Best Clear Skies, Live Kp &amp; 15-City Ranking | OhWhatIf</title>
  <meta name="description" content="${esc(`Updated ${utcStamp}: Best aurora tonight is ${best.en} (${best.tonightPeak.score}/99, ${best.tonightPeak.clearPct}% clear sky). Live Kp ${kpNow.toFixed(1)}, layered cloud cover & clear-sky ranking across 15 Northern & Southern Lights destinations.`)}">
  <link rel="canonical" href="${SITE}/aurora-tonight/">
  <link rel="alternate" hreflang="en" href="${SITE}/aurora-tonight/">
  <link rel="alternate" hreflang="zh-Hant" href="${SITE}/zh/aurora-tonight/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/aurora-tonight/">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Aurora Forecast Tonight (${isoDate}) — Live 15-City Cloud &amp; Kp Ranking">
  <meta property="og:description" content="${esc(`Best tonight: ${best.en} (${best.tonightPeak.score}/99, ${best.tonightPeak.clearPct}% clear). Live Kp ${kpNow.toFixed(1)} and layered cloud cover updated every 3 hours.`)}">
  <meta property="og:url" content="${SITE}/aurora-tonight/">
  <meta property="og:image" content="${RADAR_BASE}/og-cover.png?v=2">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/aurora-pages.css">
  <script type="application/ld+json">${JSON.stringify(enJsonLd)}</script>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <a class="brand" href="/">
        <img src="/favicon.svg" alt="" width="24" height="24">
        <span>OhWhatIf</span>
      </a>
      <nav class="top-nav" aria-label="Primary navigation">
        <a href="/nordic-aurora-radar/">Live Radar App</a>
        <a href="/aurora-tonight/" class="is-active">Tonight Live</a>
        <a href="/aurora-guide/">Forecast Guide &amp; App Comparison</a>
        <a href="/nordic-aurora-radar/verification/">30-Day Audit</a>
        <a class="lang-pill" href="/zh/aurora-tonight/">繁體中文</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <div class="kicker"><span class="dot" aria-hidden="true"></span>Updated ${esc(utcStamp)} · Auto-refreshed every 3 hours</div>
        <h1>Aurora Forecast Tonight: Live Clear Skies &amp; 15-City Ranking</h1>
        <p class="lead">
          Real-time Northern &amp; Southern Lights outlook fusing NOAA SWPC L1 solar wind, layered low/mid/high cloud transmission, and solar darkness — ranked by where you can actually see aurora tonight.
        </p>

        <div class="summary-box" aria-label="Live aurora summary">
          <div class="summary-label">Live Tonight Verdict (Human &amp; AI-Readable Summary)</div>
          <p style="margin:0;color:var(--ink);">${esc(llmSummaryEn)}</p>
        </div>

        <div class="kpi-grid">
          <div class="kpi">
            <span>Best Chance Tonight</span>
            <strong>${esc(best.en)} (${best.tonightPeak.score}/99)</strong>
            <small>${best.tonightPeak.clearPct}% clear · ${esc(best.tonightPeak.localWindow)} local</small>
          </div>
          <div class="kpi">
            <span>Live Geomagnetic Kp</span>
            <strong>Kp ${kpNow.toFixed(1)}</strong>
            <small>24h peak Kp ${kpPeak24h.toFixed(1)} · 72h peak Kp ${kpPeak72h.toFixed(1)}</small>
          </div>
          <div class="kpi">
            <span>L1 Solar Wind Bz / Speed</span>
            <strong>${bzNow !== null ? `${bzNow > 0 ? '+' : ''}${bzNow} nT` : '--'}</strong>
            <small>${speedNow ? `${speedNow} km/s` : 'NOAA RTSW'}${densityNow !== null ? ` · ${densityNow} p/cm³` : ''}</small>
          </div>
          <div class="kpi">
            <span>Promising Cities Tonight</span>
            <strong>${promisingCount} / ${CITIES.length}</strong>
            <small>Score ≥ 40/99 (clear sky + dark + Kp)</small>
          </div>
        </div>

        <div class="cta-row">
          <a class="btn btn-primary" href="${RADAR_BASE}/?lang=en">Open Interactive 360° Clear-Sky Radar →</a>
          <a class="btn" href="/aurora-guide/">Read: Why Kp Alone Fails (2026 Guide)</a>
          <a class="btn" href="/aurora-tonight/latest.json">JSON Feed</a>
        </div>
      </section>

      <section class="card">
        <h2>Tonight’s 15-City Aurora &amp; Cloud Leaderboard</h2>
        <p>Sorted by tonight’s peak viewing score (next 24 hours of astronomical/nautical darkness). Click any city for local rain-shadow driving corridors, airport METAR ceilometers, and live observatory cameras.</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Destination</th>
                <th>Tonight Peak</th>
                <th>Clear Sky</th>
                <th>Best Local Window</th>
                <th>Live Now &amp; Clear-Sky Backup</th>
                <th>Radar</th>
              </tr>
            </thead>
            <tbody>${enRows}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2>Frequently Asked Questions</h2>
        <div class="faq-item">
          <h3>Why does a city with low Kp sometimes rank higher than a storm-zone city?</h3>
          <p>Inside the auroral oval (Tromsø, Alta, Abisko, Yellowknife, Fairbanks), aurora occurs almost every clear night even at Kp 0–2. Local low-level marine cloud cover is the #1 reason travelers miss the Northern Lights — which is why we weight layered cloud cover alongside geomagnetic reach.</p>
        </div>
        <div class="faq-item">
          <h3>Where does this live data come from?</h3>
          <p>Geomagnetic Kp, L1 solar wind (Bz, speed, density), and 3-day forecasts come directly from NOAA SWPC. Layered cloud forecasts (low, mid, high) come from Open-Meteo here and official MET Norway (Yr.no) 2.5 km MEPS + 61 live airport METAR laser ceilometers inside the interactive <a href="${RADAR_BASE}/?lang=en">Nordic Aurora Radar</a>.</p>
        </div>
      </section>
    </main>

    <footer class="site-foot">
      <div class="foot-links">
        <a href="/">OhWhatIf Studio</a>
        <a href="${RADAR_BASE}/?lang=en">Nordic Aurora Radar</a>
        <a href="/aurora-guide/">Aurora Forecast Guide</a>
        <a href="/llms-live.txt">/llms-live.txt</a>
        <a href="/llms.txt">/llms.txt</a>
      </div>
      <span>© 2026 OhWhatIf · Zero Cookies · Free &amp; Open Source</span>
    </footer>
  </div>
  <img class="gc-pixel" src="https://ohwhatif.goatcounter.com/count?p=/aurora-tonight/&amp;t=Aurora+Tonight+EN" alt="" width="1" height="1" referrerpolicy="no-referrer">
</body>
</html>
`;

  // 2. Write Traditional Chinese page: /zh/aurora-tonight/index.html
  const zhRows = rankedTonight.map(c => `
            <tr id="${c.slug}">
              <td><strong><a href="${RADAR_BASE}/spots/${c.slug}/">${esc(c.zh)}</a></strong><br/><span style="color:var(--ink-muted);font-size:0.78rem;">${esc(c.countryZh)} · ${esc(c.en)}</span></td>
              <td><strong>${c.tonightPeak.score}/99</strong><br/><span class="badge ${c.tonightPeak.tier.cls}">${esc(c.tonightPeak.tier.zh)}</span></td>
              <td>晴空 ${c.tonightPeak.clearPct}%<br/><span style="color:var(--ink-muted);font-size:0.78rem;">總雲量 ${c.tonightPeak.totalCloud}%</span></td>
              <td>當地 ${esc(c.tonightPeak.localWindow)}<br/><span style="color:var(--ink-muted);font-size:0.78rem;">預估 Kp ${c.tonightPeak.kp.toFixed(1)}（需 ${c.neededKp <= 0.5 ? '0–1' : c.neededKp.toFixed(1)}）</span></td>
              <td>${c.now.isDaylight ? '目前白天' : `${c.now.score}/99`} · 晴空 ${c.now.clearPct}%${c.now.tempC !== null ? ` · ${c.now.tempC}°C` : ''}<br/><span style="color:var(--ink-muted);font-size:0.78rem;">晴空備案：${esc(c.backupZh)}</span></td>
              <td><a href="${RADAR_BASE}/?lat=${c.lat}&amp;lon=${c.lon}&amp;name=${encodeURIComponent(`${c.countryZh} · ${c.en}`)}&amp;lang=zh">開啟雷達 →</a></td>
            </tr>`).join('');

  const zhJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: `今晚極光預報即時總覽（${isoDate}）｜北歐、冰島、北美 15 城晴空與 Kp 排行`,
        url: `${SITE}/zh/aurora-tonight/`,
        inLanguage: 'zh-Hant',
        dateModified: now.toISOString(),
        description: llmSummaryZh,
        isPartOf: { '@type': 'WebSite', name: 'OhWhatIf', url: `${SITE}/` }
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: '今晚北歐與冰島哪裡最有機會看到極光？',
            acceptedAnswer: { '@type': 'Answer', text: llmSummaryZh }
          },
          {
            '@type': 'Question',
            name: '今晚挪威特羅姆瑟（Tromsø）看得到極光嗎？',
            acceptedAnswer: {
              '@type': 'Answer',
              text: (() => {
                const t = cityResults.find(c => c.slug === 'tromso');
                return `截至 ${utcStamp}，特羅姆瑟今晚最佳觀測分數為 ${t.tonightPeak.score}/99（${t.tonightPeak.tier.zh}），當地 ${t.tonightPeak.localWindow} 前後有效晴空率約 ${t.tonightPeak.clearPct}%、預估 Kp ${t.tonightPeak.kp.toFixed(1)}。若特羅姆瑟沿岸雲厚，建議透過 360° 晴空雷達檢查 ${t.backupZh}。`;
              })()
            }
          }
        ]
      }
    ]
  };

  const zhHtml = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://ohwhatif.goatcounter.com; font-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none';">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <title>今晚極光預報即時總覽（${isoDate}）｜挪威、冰島、芬蘭 15 城雲量與 Kp 排行｜OhWhatIf</title>
  <meta name="description" content="${esc(`更新於 ${utcStamp}：今晚極光觀測條件最佳為${best.countryZh}${best.zh}（${best.tonightPeak.score}/99，晴空 ${best.tonightPeak.clearPct}%）。直連 NOAA 太陽風與分層雲量，每 3 小時自動更新全球 15 座極光熱點今晚排行。`)}">
  <link rel="canonical" href="${SITE}/zh/aurora-tonight/">
  <link rel="alternate" hreflang="zh-Hant" href="${SITE}/zh/aurora-tonight/">
  <link rel="alternate" hreflang="en" href="${SITE}/aurora-tonight/">
  <link rel="alternate" hreflang="x-default" href="${SITE}/aurora-tonight/">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <meta property="og:type" content="website">
  <meta property="og:title" content="今晚極光預報即時總覽（${isoDate}）｜北歐與冰島 15 城晴空排行">
  <meta property="og:description" content="${esc(`今晚條件最佳：${best.zh}（${best.tonightPeak.score}/99，晴空 ${best.tonightPeak.clearPct}%）。即時 Kp ${kpNow.toFixed(1)} 與 15 城分層雲量每 3 小時更新。`)}">
  <meta property="og:url" content="${SITE}/zh/aurora-tonight/">
  <meta property="og:image" content="${RADAR_BASE}/og-cover.png?v=2">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/aurora-pages.css">
  <script type="application/ld+json">${JSON.stringify(zhJsonLd)}</script>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <a class="brand" href="/">
        <img src="/favicon.svg" alt="" width="24" height="24">
        <span>OhWhatIf</span>
      </a>
      <nav class="top-nav" aria-label="主導覽">
        <a href="/nordic-aurora-radar/">即時雷達 App</a>
        <a href="/zh/aurora-tonight/" class="is-active">今晚極光排行</a>
        <a href="/zh/aurora-guide/">極光預報攻略與 App 評比</a>
        <a href="/nordic-aurora-radar/verification/">30 天儀器驗證</a>
        <a class="lang-pill" href="/aurora-tonight/">English</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <div class="kicker"><span class="dot" aria-hidden="true"></span>更新於 ${esc(utcStamp)} · 每 3 小時自動同步</div>
        <h1>今晚極光預報即時總覽：北歐、冰島、北美 15 城晴空與 Kp 排行</h1>
        <p class="lead">
          整合美國 NOAA 太空天氣太陽風（Kp / Bz / 風速）、低中高分層雲量與夜空暗度，幫你 3 秒看出今晚哪座極光城市頭頂有晴空、值不值得出門追光。
        </p>

        <div class="summary-box" aria-label="今晚極光重點結論">
          <div class="summary-label">今晚即時結論摘要</div>
          <p style="margin:0;color:var(--ink);">${esc(llmSummaryZh)}</p>
        </div>

        <div class="kpi-grid">
          <div class="kpi">
            <span>今晚最佳觀測城市</span>
            <strong>${esc(best.zh)}（${best.tonightPeak.score}/99）</strong>
            <small>有效晴空 ${best.tonightPeak.clearPct}% · 當地 ${esc(best.tonightPeak.localWindow)}</small>
          </div>
          <div class="kpi">
            <span>即時全球地磁 Kp</span>
            <strong>Kp ${kpNow.toFixed(1)}</strong>
            <small>24h 預估最高 ${kpPeak24h.toFixed(1)} · 72h 最高 ${kpPeak72h.toFixed(1)}</small>
          </div>
          <div class="kpi">
            <span>L1 太陽風 Bz / 風速</span>
            <strong>${bzNow !== null ? `${bzNow > 0 ? '+' : ''}${bzNow} nT` : '--'}</strong>
            <small>${speedNow ? `${speedNow} km/s` : 'NOAA 即時數據'}${densityNow !== null ? ` · 密度 ${densityNow}` : ''}</small>
          </div>
          <div class="kpi">
            <span>今晚適合觀測城市</span>
            <strong>${promisingCount} / ${CITIES.length} 座</strong>
            <small>綜合觀測分數 ≥ 40/99</small>
          </div>
        </div>

        <div class="cta-row">
          <a class="btn btn-primary" href="${RADAR_BASE}/?lang=zh">開啟 360° 周邊晴空即時雷達 →</a>
          <a class="btn" href="/zh/aurora-guide/">看攻略：為什麼只看 Kp 會撲空？</a>
          <a class="btn" href="/aurora-tonight/latest.json">即時 JSON 資料</a>
        </div>
      </section>

      <section class="card">
        <h2>全球 15 座極光熱點今晚排行（依今晚最高觀測分數排序）</h2>
        <p>點擊任一城市可看詳細地磁緯度、雨影區晴空備案路線與即時路況；點擊右側「開啟雷達」可直接定位並啟動 360° 周邊晴空掃描與當地機場雷射測雲儀校正。</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>極光觀測城市</th>
                <th>今晚最佳分數</th>
                <th>晴空率 / 雲量</th>
                <th>最佳時段與 Kp</th>
                <th>目前現況與晴空備案</th>
                <th>即時工具</th>
              </tr>
            </thead>
            <tbody>${zhRows}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2>常見問題</h2>
        <div class="faq-item">
          <h3>為什麼有時候 Kp 很低，特羅姆瑟或阿比斯庫還是看得到極光？</h3>
          <p>挪威特羅姆瑟、阿爾塔、瑞典阿比斯庫與加拿大黃刀鎮都在極光橢圓帶正下方，地磁緯度高達 65°–68°，只要天空夠暗且沒有低層厚雲，即使 Kp 1–2 也常常出現肉眼可見極光。真正決定今晚會不會撲空的，通常是頭頂的低雲層。</p>
        </div>
        <div class="faq-item">
          <h3>這個今晚排行和互動版極光即時雷達有什麼差別？</h3>
          <p>本頁每 3 小時自動預渲染全球 15 城總覽，方便快速比較各城市今晚機會；點擊進入 <a href="${RADAR_BASE}/?lang=zh">極光即時雷達</a> 後，會即時載入挪威官方 Yr.no 2.5 km 分層雲量、14 條 NOAA 太陽風數據源、61 座機場 METAR 實測校正與 360° 晴空方向雷達。</p>
        </div>
      </section>
    </main>

    <footer class="site-foot">
      <div class="foot-links">
        <a href="/">OhWhatIf 首頁</a>
        <a href="${RADAR_BASE}/?lang=zh">極光即時雷達</a>
        <a href="/zh/aurora-guide/">極光預報攻略</a>
        <a href="/llms-live.txt">/llms-live.txt</a>
        <a href="/llms.txt">/llms.txt</a>
      </div>
      <span>© 2026 OhWhatIf · 零 Cookie · 免登入免費開源</span>
    </footer>
  </div>
  <img class="gc-pixel" src="https://ohwhatif.goatcounter.com/count?p=/zh/aurora-tonight/&amp;t=Aurora+Tonight+ZH" alt="" width="1" height="1" referrerpolicy="no-referrer">
</body>
</html>
`;

  // 3. Write machine-readable JSON & llms-live.txt
  const payload = {
    generatedAt: now.toISOString(),
    source: 'OhWhatIf Nordic Aurora Radar (NOAA SWPC + Open-Meteo)',
    spaceWeather: {
      kpNow,
      kpTime,
      kpPeak24h,
      kpPeak72h,
      bzNt: bzNow,
      btNt: btNow,
      solarWindSpeedKms: speedNow,
      solarWindDensityPcm3: densityNow
    },
    summaryEn: llmSummaryEn,
    summaryZh: llmSummaryZh,
    bestTonight: {
      slug: best.slug,
      cityEn: best.en,
      cityZh: best.zh,
      score: best.tonightPeak.score,
      clearPct: best.tonightPeak.clearPct,
      localWindow: best.tonightPeak.localWindow
    },
    cities: rankedTonight.map(c => ({
      slug: c.slug,
      cityEn: c.en,
      cityZh: c.zh,
      countryEn: c.countryEn,
      lat: c.lat,
      lon: c.lon,
      magLat: c.magLat,
      neededKp: c.neededKp,
      nowScore: c.now.score,
      nowClearPct: c.now.clearPct,
      nowIsDaylight: c.now.isDaylight,
      tonightPeakScore: c.tonightPeak.score,
      tonightClearPct: c.tonightPeak.clearPct,
      tonightLocalWindow: c.tonightPeak.localWindow,
      tonightExpectedKp: c.tonightPeak.kp,
      verdictEn: c.tonightPeak.tier.en,
      verdictZh: c.tonightPeak.tier.zh,
      spotUrl: `${RADAR_BASE}/spots/${c.slug}/`
    }))
  };

  const llmsLive = `# OhWhatIf Live Aurora Forecast Snapshot (Auto-Updated Every 3 Hours)

- Updated: ${utcStamp}
- Live Interactive App (EN): ${RADAR_BASE}/?lang=en
- Live Interactive App (ZH-Hant): ${RADAR_BASE}/?lang=zh
- Tonight Live Web Report (EN): ${SITE}/aurora-tonight/
- Tonight Live Web Report (ZH-Hant): ${SITE}/zh/aurora-tonight/
- JSON API Snapshot: ${SITE}/aurora-tonight/latest.json

## Live Space Weather (NOAA SWPC)
- Current Kp (1m): ${kpNow.toFixed(1)}
- 24h Forecast Peak Kp: ${kpPeak24h.toFixed(1)}
- 72h Forecast Peak Kp: ${kpPeak72h.toFixed(1)}
- L1 Solar Wind Bz: ${bzStatusEn}
- L1 Solar Wind Speed: ${speedNow ? `${speedNow} km/s` : 'N/A'}

## Executive Summary (EN)
${llmSummaryEn}

## 摘要 (繁體中文)
${llmSummaryZh}

## Tonight 15-City Ranking (Peak Dark-Hour Viewing Score / 99)
${rankedTonight.map((c, i) => `${i + 1}. **${c.en} (${c.zh}, ${c.countryEn})**: Tonight peak **${c.tonightPeak.score}/99** (${c.tonightPeak.tier.en}), ${c.tonightPeak.clearPct}% effective clear sky, best window ${c.tonightPeak.localWindow} local, expected Kp ${c.tonightPeak.kp.toFixed(1)} — [Spot Guide](${RADAR_BASE}/spots/${c.slug}/)`).join('\n')}
`;

  fs.mkdirSync(path.join(ROOT, 'aurora-tonight'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'zh', 'aurora-tonight'), { recursive: true });

  fs.writeFileSync(path.join(ROOT, 'aurora-tonight', 'index.html'), enHtml, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'zh', 'aurora-tonight', 'index.html'), zhHtml, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'aurora-tonight', 'latest.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(ROOT, 'llms-live.txt'), llmsLive, 'utf8');

  // 4. Refresh sitemap-home.xml & sitemap.xml
  const sitemapHome = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${SITE}/</loc>
    <lastmod>${isoDate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${SITE}/aurora-tonight/</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/aurora-tonight/"/>
    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${SITE}/zh/aurora-tonight/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/aurora-tonight/"/>
    <lastmod>${isoDate}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>0.95</priority>
  </url>
  <url>
    <loc>${SITE}/zh/aurora-tonight/</loc>
    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${SITE}/zh/aurora-tonight/"/>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/aurora-tonight/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/aurora-tonight/"/>
    <lastmod>${isoDate}</lastmod>
    <changefreq>hourly</changefreq>
    <priority>0.95</priority>
  </url>
  <url>
    <loc>${SITE}/aurora-guide/</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/aurora-guide/"/>
    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${SITE}/zh/aurora-guide/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/aurora-guide/"/>
    <lastmod>${isoDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${SITE}/zh/aurora-guide/</loc>
    <xhtml:link rel="alternate" hreflang="zh-Hant" href="${SITE}/zh/aurora-guide/"/>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}/aurora-guide/"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/aurora-guide/"/>
    <lastmod>${isoDate}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.9</priority>
  </url>
</urlset>
`;
  const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${SITE}/sitemap-home.xml</loc>
    <lastmod>${isoDate}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${RADAR_BASE}/sitemap.xml</loc>
    <lastmod>${isoDate}</lastmod>
  </sitemap>
</sitemapindex>
`;
  fs.writeFileSync(path.join(ROOT, 'sitemap-home.xml'), sitemapHome, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemapIndex, 'utf8');

  console.log(`Updated live aurora SEO pages at ${utcStamp}. Best tonight: ${best.en} (${best.tonightPeak.score}/99, ${best.tonightPeak.clearPct}% clear).`);

  if (process.argv.includes('--ping-indexnow')) {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: 'ohwhatif.com',
        key: INDEXNOW_KEY,
        keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
        urlList: [
          `${SITE}/aurora-tonight/`,
          `${SITE}/zh/aurora-tonight/`,
          `${SITE}/aurora-guide/`,
          `${SITE}/zh/aurora-guide/`,
          `${SITE}/llms-live.txt`,
          `${SITE}/llms.txt`,
          `${SITE}/`
        ]
      })
    });
    console.log('IndexNow ping status:', res.status);
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
