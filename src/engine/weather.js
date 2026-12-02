// The weather in Amman, live: the current weather from Open-Meteo (https://open-meteo.com, free, no key,
// CC BY 4.0, so the weather card links to it). Fetched when the game starts and every 15 minutes (the
// rate Open-Meteo updates "current"), kept in localStorage so a reload does not fetch again, and turned
// into a few amounts the scene reads (src/weatherfx.js): cloud, rain, snow, fog, storm and wind. They fade
// toward the new weather over half a minute, so a change rolls in instead of snapping.
// The weather card can fix it instead (sunny, rain, snow...); ?weather=rain in the URL does that for tests.

const AMMAN = { lat: 31.9539, lon: 35.9106 };
const URL_NOW = `https://api.open-meteo.com/v1/forecast?latitude=${AMMAN.lat}&longitude=${AMMAN.lon}&current=temperature_2m,is_day,weather_code,cloud_cover,precipitation,rain,showers,snowfall,wind_speed_10m,wind_direction_10m&timezone=Asia%2FAmman`;
const CACHE_KEY = 'roji-world-weather-live';
const MODE_KEY = 'roji-world-weather';
const REFRESH = 15 * 60 * 1000;
const STALE = 3 * 60 * 60 * 1000; // older than this, the cached weather is not shown as live

// WMO weather codes (the ones Open-Meteo uses) to what the scene shows
const CODES = {
  0: ['clear', 'Clear'],
  1: ['clear', 'Mostly clear'],
  2: ['partly', 'Partly cloudy'],
  3: ['cloudy', 'Overcast'],
  45: ['fog', 'Fog'],
  48: ['fog', 'Freezing fog'],
  51: ['drizzle', 'Light drizzle', 0.25],
  53: ['drizzle', 'Drizzle', 0.35],
  55: ['drizzle', 'Heavy drizzle', 0.45],
  56: ['drizzle', 'Freezing drizzle', 0.3],
  57: ['drizzle', 'Freezing drizzle', 0.45],
  61: ['rain', 'Light rain', 0.5],
  63: ['rain', 'Rain', 0.72],
  65: ['rain', 'Heavy rain', 1],
  66: ['rain', 'Freezing rain', 0.55],
  67: ['rain', 'Freezing rain', 0.85],
  71: ['snow', 'Light snow', 0.45],
  73: ['snow', 'Snow', 0.72],
  75: ['snow', 'Heavy snow', 1],
  77: ['snow', 'Snow grains', 0.35],
  80: ['rain', 'Light showers', 0.55],
  81: ['rain', 'Showers', 0.78],
  82: ['rain', 'Heavy showers', 1],
  85: ['snow', 'Snow showers', 0.6],
  86: ['snow', 'Heavy snow showers', 1],
  95: ['storm', 'Thunderstorm', 0.9],
  96: ['storm', 'Thunderstorm with hail', 0.95],
  99: ['storm', 'Thunderstorm with hail', 1],
};

// Weather the card can fix, as if it were a reading (code, cloud cover, wind km/h)
const FIXED = {
  clear: { code: 0, cloud: 5, wind: 8 },
  cloudy: { code: 3, cloud: 95, wind: 14 },
  rain: { code: 63, cloud: 100, wind: 18 },
  storm: { code: 95, cloud: 100, wind: 34 },
  snow: { code: 73, cloud: 100, wind: 10 },
  fog: { code: 45, cloud: 100, wind: 4 },
};

export const WEATHER_CHOICES = [
  { id: 'live', label: 'Live', sub: 'The weather in Amman now' },
  { id: 'clear', label: 'Sunny' },
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'rain', label: 'Rain' },
  { id: 'storm', label: 'Thunderstorm' },
  { id: 'snow', label: 'Snow' },
  { id: 'fog', label: 'Fog' },
];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const approach = (cur, to, dt, rate) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

export class Weather {
  constructor({ override = null } = {}) {
    const pick = override || localStorage.getItem(MODE_KEY) || 'live';
    this.mode = FIXED[pick] || pick === 'live' ? pick : 'live';
    this.live = this.readCache(); // { at, temp, code, cloud, precip, snowfall, wind, windDir }
    this.status = this.live ? 'cached' : 'none';
    // What the scene shows now (0..1, eased toward the target) and the target
    this.now = { cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0, windDir: 270 };
    this.target = { ...this.now };
    this.first = true;
    this.listeners = new Set();
    this.timer = null;
  }

  // Start fetching (live mode) and keep it fresh while the page is open
  start() {
    this.retarget();
    this.refresh();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.refresh(), REFRESH);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.refresh();
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  setMode(mode) {
    this.mode = FIXED[mode] || mode === 'live' ? mode : 'live';
    this.quick = 5; // a weather picked on the card arrives in a few seconds
    if (this.mode === 'live') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, this.mode);
    this.retarget();
    if (this.mode === 'live') this.refresh();
  }

  readCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      return c && typeof c.at === 'number' && num(c.code) !== null ? c : null;
    } catch {
      return null;
    }
  }

  async refresh(force = false) {
    if (this.mode !== 'live' || this.busy) return;
    if (!force && this.live && Date.now() - this.live.at < REFRESH - 30 * 1000) return;
    this.busy = true;
    const ac = new AbortController();
    const stop = setTimeout(() => ac.abort(), 10000);
    try {
      const res = await fetch(URL_NOW, { signal: ac.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`weather ${res.status}`);
      const c = (await res.json())?.current || {};
      const code = num(c.weather_code);
      if (code === null) throw new Error('weather: no code');
      this.live = {
        at: Date.now(),
        time: typeof c.time === 'string' ? c.time.slice(0, 16) : '',
        temp: num(c.temperature_2m),
        code,
        cloud: num(c.cloud_cover),
        precip: num(c.precipitation) ?? 0,
        snowfall: num(c.snowfall) ?? 0,
        wind: num(c.wind_speed_10m) ?? 0,
        windDir: num(c.wind_direction_10m) ?? 270,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.live));
      this.status = 'live';
    } catch (e) {
      // Keep showing the last reading; without one the sky stays clear
      this.error = String(e?.message || e);
      this.status = this.live ? 'cached' : 'none';
    } finally {
      clearTimeout(stop);
      this.busy = false;
      this.retarget();
    }
  }

  // The reading the scene follows: a fixed choice, the live one, or clear when there is none
  reading() {
    if (this.mode !== 'live') return { ...FIXED[this.mode], temp: null, precip: 0, snowfall: 0, windDir: 250 };
    if (this.live && Date.now() - this.live.at < STALE) return this.live;
    return null;
  }

  retarget() {
    const r = this.reading();
    const T = this.target;
    if (!r) {
      Object.assign(T, { cloud: 0.1, rain: 0, snow: 0, fog: 0, storm: 0, wind: 2, windDir: 270 });
    } else {
      const [kind, , amount = 0] = CODES[r.code] || CODES[r.code - (r.code % 10)] || ['clear', ''];
      const cover = r.cloud !== null && r.cloud !== undefined ? r.cloud / 100 : { clear: 0.1, partly: 0.5, cloudy: 0.95 }[kind] ?? 1;
      const wet = kind === 'rain' || kind === 'drizzle' || kind === 'storm';
      T.cloud = Math.min(1, Math.max(cover, wet || kind === 'snow' || kind === 'fog' ? 0.9 : 0));
      T.rain = wet ? Math.max(amount, Math.min(1, (r.precip || 0) / 4)) : 0;
      T.snow = kind === 'snow' ? Math.max(amount, Math.min(1, (r.snowfall || 0) / 1.5)) : 0;
      T.fog = kind === 'fog' ? 1 : 0;
      T.storm = kind === 'storm' ? 1 : 0;
      T.wind = Math.min(20, (r.wind || 0) / 3.6); // m/s
      T.windDir = r.windDir ?? 270;
    }
    for (const fn of this.listeners) fn(this);
  }

  // Ease what is shown toward the target (the first frame jumps there)
  update(dt) {
    const N = this.now;
    const T = this.target;
    if (this.first) {
      Object.assign(N, T);
      this.first = false;
      return N;
    }
    const rate = this.quick > 0 ? 0.9 : 0.12;
    this.quick = Math.max(0, (this.quick || 0) - dt);
    for (const k of ['cloud', 'rain', 'snow', 'fog', 'storm', 'wind']) N[k] = approach(N[k], T[k], dt, rate);
    N.windDir = T.windDir;
    return N;
  }

  // For the chip and the card
  label() {
    const r = this.reading();
    const [kind, name] = r ? CODES[r.code] || ['cloudy', 'Cloudy'] : ['clear', ''];
    return {
      kind,
      name: this.mode === 'live' ? name : WEATHER_CHOICES.find((c) => c.id === this.mode)?.label || name,
      temp: r && r.temp !== null && r.temp !== undefined ? Math.round(r.temp) : null,
      wind: r ? Math.round(r.wind || 0) : null,
      live: this.mode === 'live',
      status: this.mode === 'live' ? this.status : 'fixed',
      at: r?.at || null,
    };
  }
}
