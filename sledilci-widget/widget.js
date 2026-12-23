{ const call = connector.call, json = t => { try { const x = typeof t === "string" ? JSON.parse(t) : t; return typeof x === "object" ? x : null; } catch {} }, inner = d => (d && Object.keys(d).join() === "result" ? json(d.result) : null); connector.call = async (tool, input) => { const r = await call(tool, input), d = inner(r.data) ?? json(r.text) ?? (r.text[0] === "{" ? json("[" + r.text.replace(/\}\s*\n\{/g, "},{") + "]") : null) ?? r.data; return { text: r.text, data: d?.result === null && Object.keys(d).length === 1 ? null : inner(d) ?? d }; }; }

const read = async (ctx, tool, input) => { const s = ctx.state; if (s.byTap && !ctx.isTap) return null; if (s.tapUntil > ctx.now) input = s.tapInput; try { const r = await connector.call(tool, input); if (s.tapInput && !s.tapUntil) s.byTap = s.tapInput = null; s.tapUntil = 0; return s.byTap && !r.text && !r.data ? null : r; } catch (e) { if (e.confirm) { s.tapUntil = ctx.now + 20000; s.tapInput = input; } else if (!e.message.endsWith("only in an action, after a tap")) throw e; s.byTap = true; return null; } };

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};

const P = (light, dark) => ({ light, dark });
const { t, second, quiet, main, round, root, gray, accent, muted } = system({ ground: P("#C0D4FE", "#152448"), well: P("#A8C4FE", "#21335E"), ink: P("#111E3B", "#ECF2FE"), gray: P("#111E3BBF", "#ECF2FEB8"), accent: P("#1B3D9C", "#ADC7FF"), muted: P("#111E3BB8", "#ECF2FE9E") });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const REFRESH = 360;
// Instagram gives only today's count, so the widget keeps its own log of it, 1 entry a day.
// Only the Slovenian profiles: 1 Windsor account id per platform.
const PL = [
  { k: "tt", name: "TikTok", src: "tiktok_organic", fields: ["date", "account_name", "total_followers_count"], field: "total_followers_count", acc: "_000rZls2SMxeB8F2grXhbFnNZkLvAGvuSRg" },
  { k: "ig", name: "Instagram", src: "instagram", fields: ["account_name", "followers_count"], field: "followers_count", log: true, acc: "17841462551154466" },
  { k: "fb", name: "Facebook", src: "facebook_organic", fields: ["date", "account_name", "page_follows"], field: "page_follows", acc: "1481054115087474" },
];
const input = p => ({ connector: p.src, fields: p.fields, date_preset: "last_7d", accounts: [p.acc] });
const isoDay = day => new Date(day * DAY).toISOString().slice(0, 10);
const rowsOf = (r, p, ctx, old) => {
  const d = r?.data;
  if (!d || !Array.isArray(d.data)) throw new Error("Windsor " + p.name + ": " + (d?.status ?? "no data"));
  const today = isoDay(dayOf(ctx.now, ctx.timeZone));
  const rows = d.data.slice(0, 60).map(x => ({ date: p.log ? today : String(x?.date ?? "").slice(0, 10), acc: String(x?.account_name ?? ""), v: Number(x?.[p.field]) || 0 })).filter(x => x.v > 0 || p.log);
  if (!p.log) return rows;
  const keep = (old ?? []).filter(x => x.date !== today), days = [...new Set(keep.map(x => x.date))].sort().slice(-7);
  return keep.filter(x => days.includes(x.date)).concat(rows);
};
const fmt = (n, loc) => { const nf = (v, d) => new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  return n >= 1e6 ? nf(n / 1e6, 1) + "M" : n >= 1e5 ? nf(Math.round(n / 1e3), 0) + "K" : n >= 1e4 ? nf(n / 1e3, 1) + "K" : nf(n, 0); };
const plus = (n, loc) => (n == null ? "–" : (n >= 0 ? "+" : "−") + fmt(Math.abs(n), loc));

const sums = ctx => {
  const plat = ctx.state.platSi ?? {};
  const per = PL.map(p => { const rows = plat[p.k] ?? [], dates = [...new Set(rows.map(r => r.date))].filter(d => !isNaN(dayOf(d))).sort().slice(-8);
    const tot = dates.map(d => rows.filter(r => r.date === d).reduce((a, r) => a + r.v, 0));
    const accs = [...new Set(rows.map(r => r.acc))].map(a => { const own = dates.map(d => rows.find(r => r.date === d && r.acc === a)?.v).filter(v => v != null);
      return { name: a || p.name, plat: p, now: own[own.length - 1] ?? 0, gain: own.length > 1 ? own[own.length - 1] - own[0] : null }; });
    return { ...p, tot, now: tot[tot.length - 1] ?? 0, gain: tot.length > 1 ? tot[tot.length - 1] - tot[0] : null, accs, has: tot.length > 0 }; });
  const known = per.filter(p => p.gain != null);
  return { per, any: per.some(p => p.has), total: per.reduce((a, p) => a + p.now, 0), gain: known.length ? known.reduce((a, p) => a + p.gain, 0) : null, accs: per.flatMap(p => p.accs).sort((a, b) => b.now - a.now) };
};

const stale = ctx => ctx.state.at && (ctx.state.byTap || ctx.now - ctx.state.at > 2 * REFRESH * 60000);
const label = (ctx, s, font = 15) => stale(ctx) ? Text({ date: ctx.state.at, style: "relative", font, color: gray, lineLimit: 1 }) : second(s, font);
const again = (ctx, side) => ctx.state.tapUntil > ctx.now ? quiet("Tapni znova", "refresh", undefined, { font: 13 }) : round("arrow-clockwise", "Osveži", "refresh", undefined, { frameAlign: side });
const spark = (p, w, h) => p.tot.length > 1
  ? Chart({ type: "line", data: p.tot, color: accent, lineWidth: 2.5, smooth: true, mark: { at: -1, dot: 6 }, xAxis: false, yAxis: false, width: w, height: h, label: "Rast sledilcev" })
  : t("od danes", 13, "regular", { color: muted, width: w, height: h, frameAlign: "center" });
const meter = (share, w, o = {}) => ZStack({ align: "leading", width: w, height: 6, ...o }, Capsule({ fill: { color: P("#111E3B", "#ECF2FE"), opacity: 0.15 }, width: w, height: 6 }),
  Capsule({ fill: accent, width: Math.max(6, Math.min(1, share) * w), height: 6, accentable: true }));
const platRow = (ctx, p, h, w) => HStack({ spacing: 12, height: h, maxWidth: "infinity" },
  VStack({ align: "leading", spacing: 8, ...LEFT }, t(p.name, 15, "semibold"), second(p.gain == null ? "rast od jutri" : plus(p.gain, ctx.locale) + " v tednu", 15)),
  spark(p, w, 32), t(fmt(p.now, ctx.locale), 17, "semibold", { monospacedDigit: true, width: 64, frameAlign: "trailing" }));

widget = {
  layout: 2,
  initialState: { platSi: null, at: 0 },
  refreshMinutes: REFRESH,
  async load(ctx) {
    // Loading by tap: 1 platform per tap, in turn. Else all 3 at each reload.
    const s = ctx.state, retry = s.tapUntil > ctx.now ? PL.find(p => p.src === s.tapInput?.connector) : null, p0 = s.byTap ? retry ?? PL[(s.turn ?? 0) % 3] : PL[0];
    const first = await read(ctx, "get_data", input(p0));
    if (!first) return;
    const plat = { ...(s.platSi ?? {}) };
    plat[p0.k] = rowsOf(first, p0, ctx, plat[p0.k]);
    s.turn = (PL.indexOf(p0) + 1) % 3;
    if (!s.byTap) for (const p of PL.filter(p => p !== p0)) { try { plat[p.k] = rowsOf(await connector.call("get_data", input(p)), p, ctx, plat[p.k]); } catch (e) { if (!plat[p.k]) plat[p.k] = null; } }
    s.platSi = plat; s.at = ctx.now;
  },
  actions: { async refresh(ctx) { ctx.isTap = true; return widget.load(ctx); } },
  timeline(ctx) { const s = ctx.state, old = s.at + 2 * REFRESH * 60000 + 1000, out = [];
    if (s.tapUntil > ctx.now) out.push({ at: s.tapUntil, state: { tapUntil: 0 } });
    if (s.at && old > ctx.now) out.push({ at: old, state: {} });
    return out.sort((a, b) => a.at - b.at); },
  render(ctx) {
    const tapping = ctx.state.tapUntil > ctx.now, f = ctx.family, S = sums(ctx), col = { ...root, align: "leading", spacing: 0 }, H = ctx.height - 40;
    const hero = (o = {}) => t(fmt(S.total, ctx.locale), 34, "bold", { contentTransition: "numericText", accentable: true, ...o });
    const week = plus(S.gain, ctx.locale) + " v tednu", top = Math.max(1, ...S.per.map(p => p.now)), topGain = Math.max(1, ...S.per.map(p => p.gain ?? 0));
    if (!S.any) return VStack({ ...col, align: "center", spacing: 8 }, Icon("users", { font: 28, style: "duotone", color: accent, fill: P("#A8C4FE", "#21335E"), label: "Sledilci" }), t("Sledilci", 17, "semibold"),
      ctx.state.byTap ? main(tapping ? "Tapni znova" : "Naloži", "refresh") : second(ctx.loadError ? "Ni podatkov" : "Nalagam sledilce", 15));
    if (f === "small") return VStack(col,
      HStack({ height: 32, maxWidth: "infinity" }, tapping ? null : t("Sledilci", 17, "semibold", LEFT), again(ctx, "trailing")),
      hero({ minScale: 0.8 }), label(ctx, "skupaj", 13), Spacer({ minLength: 4 }),
      HStack({ spacing: 4 }, t(plus(S.gain, ctx.locale), 15, "semibold", { color: accent }), second("v tednu", 15)));
    if (f === "medium") return VStack(col,
      HStack({ align: "top", spacing: 12, maxWidth: "infinity" },
        Icon((S.gain ?? 0) < 0 ? "trend-down" : "trend-up", { font: 34, style: "duotone", color: accent, fill: P("#A8C4FE", "#21335E"), width: 48, height: 59, label: (S.gain ?? 0) < 0 ? "Manj sledilcev" : "Več sledilcev" }),
        VStack({ align: "leading", spacing: 2, ...LEFT }, label(ctx, "Sledilci · " + week), hero()), again(ctx, "topTrailing")),
      Spacer({ minLength: 12 }),
      HStack({ spacing: 12, maxWidth: "infinity" }, S.per.map(p => VStack({ align: "leading", spacing: 4, ...LEFT }, second(p.name, 13),
        HStack({ spacing: 4 }, t(fmt(p.now, ctx.locale), 13, "semibold", { monospacedDigit: true }), t(plus(p.gain, ctx.locale), 13, "regular", { color: muted, monospacedDigit: true })),
        meter(p.now / top, 86, { margin: { top: 2 } })))));
    const head = HStack({ height: 32, maxWidth: "infinity" }, t("Sledilci", 17, "semibold", LEFT), again(ctx, "trailing"));
    const heroBlock = VStack({ align: "leading", spacing: 2, margin: { vertical: 12 } }, label(ctx, "Skupaj na vseh omrežjih"), HStack({ spacing: 8, align: "baseline" }, hero(), second(week, 15)));
    const rows = (h, w) => VStack({ spacing: 0, maxWidth: "infinity" }, S.per.map(p => platRow(ctx, p, h, w)));
    // A new kind of block for the tall sizes: who brought this week's growth, as bars on 1 scale.
    const growth = (w) => VStack({ align: "leading", spacing: 0, maxWidth: "infinity" }, t("Kdo je prinesel rast", 15, "semibold", { height: 28, ...LEFT }),
      S.per.map(p => VStack({ align: "leading", spacing: 4, height: 44, maxWidth: "infinity", frameAlign: "leading" },
        HStack({ spacing: 8, maxWidth: "infinity" }, second(p.name, 13, LEFT), t(plus(p.gain, ctx.locale), 13, "semibold", { monospacedDigit: true, fixedSize: true })),
        meter((p.gain ?? 0) / topGain, w))));
    if (f === "extraWide") return VStack(col, head, HStack({ align: "top", spacing: 32, ...FULL },
      VStack({ align: "leading", spacing: 0, ...FULL }, heroBlock, rows(Math.floor((H - 32 - 87) / 3), 96)),
      VStack({ align: "leading", spacing: 0, ...FULL, padding: { top: 12 } }, growth((ctx.width - 72) / 2))));
    const xl = f === "extraLarge", free = H - 32 - 87 - (xl ? 16 + 28 + 3 * 44 : 0);
    return VStack(col, head, heroBlock, rows(Math.floor(free / 3), 96), xl ? Spacer({ minLength: 16 }) : null, xl ? growth(ctx.width - 40) : null);
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const S = sums(ctx); return VStack({ spacing: 0 }, Icon("users", { font: 17, label: "Sledilci" }), Text(S.any ? fmt(S.total, ctx.locale) : "–", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const S = sums(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("Sledilci", { font: 15, weight: "semibold", lineLimit: 1 }), Text(S.any ? fmt(S.total, ctx.locale) + " skupaj" : "Ni podatkov", { font: 15, lineLimit: 1, minScale: 0.6 }),
      Text(S.gain == null ? " " : plus(S.gain, ctx.locale) + " v tednu", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const S = sums(ctx); return Text("Sledilci: " + (S.any ? fmt(S.total, ctx.locale) : "–")); },
  },
};
