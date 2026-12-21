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
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));

const P = (light, dark) => ({ light, dark });
const { t, second, main, quiet, round, root, gray } = system({ ground: P("#03642B", "#01421A"), well: P("#015122", "#003011"), ink: "#FFFFFF", gray: P("#FFFFFFC7", "#FFFFFFB8"), accent: "#EFDD71", muted: P("#FFFFFFBF", "#FFFFFF9E") });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const REFRESH = 360;
const PL = [
  { k: "tt", name: "TikTok", src: "tiktok_organic", field: "video_views", color: "#EFDD71" },
  { k: "ig", name: "Instagram", src: "instagram", field: "views", color: "#FFFFFF" },
  { k: "fb", name: "Facebook", src: "facebook_organic", field: "page_video_views", color: "#8FD6A0" },
];
const input = p => ({ connector: p.src, fields: ["date", "account_name", p.field], date_preset: "last_7d" });
const rowsOf = (r, p) => {
  const d = r?.data;
  if (!d || !Array.isArray(d.data)) throw new Error("Windsor " + p.name + ": " + (d?.status ?? "no data"));
  return d.data.slice(0, 60).map(x => ({ date: String(x?.date ?? "").slice(0, 10), acc: String(x?.account_name ?? ""), v: Number(x?.[p.field]) || 0 }));
};
const fmt = (n, loc) => { const nf = (v, d) => new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  return n >= 1e6 ? nf(n / 1e6, 1) + "M" : n >= 1e5 ? nf(Math.round(n / 1e3), 0) + "K" : n >= 1e4 ? nf(n / 1e3, 1) + "K" : nf(n, 0); };

// All numbers that render() needs, from the saved rows.
const sums = ctx => {
  const plat = ctx.state.plat ?? {}, dates = [...new Set(PL.flatMap(p => (plat[p.k] ?? []).map(r => r.date)))].filter(d => !isNaN(dayOf(d))).sort().slice(-7);
  const per = PL.map(p => { const rows = plat[p.k] ?? [], byDay = dates.map(d => rows.filter(r => r.date === d).reduce((a, r) => a + r.v, 0));
    const accs = [...new Set(rows.map(r => r.acc))].map(a => ({ name: a || p.name, plat: p, v: rows.filter(r => r.acc === a && dates.includes(r.date)).reduce((s, r) => s + r.v, 0) }));
    return { ...p, byDay, total: byDay.reduce((a, b) => a + b, 0), accs, has: !!plat[p.k] }; });
  const total = per.reduce((a, p) => a + p.total, 0), top = per.filter(p => p.total > 0).sort((a, b) => b.total - a.total)[0];
  return { dates, per, total, top, accs: per.flatMap(p => p.accs).sort((a, b) => b.v - a.v) };
};

const chart = (ctx, S, h, axis) => Chart({ type: "bar", data: S.dates.flatMap((d, i) => S.per.map(p => ({ x: sayDay(dayOf(d), ctx.locale, { weekday: "short" }), y: p.byDay[i], series: p.name, color: p.color }))),
  legend: false, yAxis: false, xAxis: axis, axisColor: gray, barRadius: 3, barWidth: 0.6, height: h, maxWidth: "infinity", label: "Ogledi po dnevih" });
const dot = p => Circle({ fill: p.color, width: 10, height: 10 });
const stale = ctx => ctx.state.at && (ctx.state.byTap || ctx.now - ctx.state.at > 2 * REFRESH * 60000);
const label = (ctx, s, font = 15) => stale(ctx) ? Text({ date: ctx.state.at, style: "relative", font, color: gray, lineLimit: 1 }) : second(s, font);
const again = (ctx, side) => ctx.state.tapUntil > ctx.now ? quiet("Tapni znova", "refresh", undefined, { font: 13 }) : round("arrow-clockwise", "Osveži", "refresh", undefined, { frameAlign: side });
const platRow = (ctx, S, p, h) => HStack({ spacing: 10, height: h, maxWidth: "infinity" }, dot(p), t(p.name, 15, "semibold", LEFT),
  second(S.total > 0 ? Math.round(p.total / S.total * 100) + " %" : "–", 15, { monospacedDigit: true, fixedSize: true }),
  t(fmt(p.total, ctx.locale), 15, "semibold", { monospacedDigit: true, width: 72, frameAlign: "trailing" }));

widget = {
  layout: 2,
  initialState: { plat: null, at: 0 },
  refreshMinutes: REFRESH,
  async load(ctx) {
    // Loading by tap: 1 platform per tap, in turn. Else all 3 at each reload.
    const s = ctx.state, retry = s.tapUntil > ctx.now ? PL.find(p => p.src === s.tapInput?.connector) : null, p0 = s.byTap ? retry ?? PL[(s.turn ?? 0) % 3] : PL[0];
    const first = await read(ctx, "get_data", input(p0));
    if (!first) return;
    const plat = { ...(s.plat ?? {}), [p0.k]: rowsOf(first, p0) };
    s.turn = (PL.indexOf(p0) + 1) % 3;
    if (!s.byTap) for (const p of PL.filter(p => p !== p0)) { try { plat[p.k] = rowsOf(await connector.call("get_data", input(p)), p); } catch (e) { if (!plat[p.k]) plat[p.k] = null; } }
    s.plat = plat; s.at = ctx.now;
  },
  actions: { async refresh(ctx) { ctx.isTap = true; return widget.load(ctx); } },
  timeline(ctx) { const s = ctx.state, old = s.at + 2 * REFRESH * 60000 + 1000, out = [];
    if (s.tapUntil > ctx.now) out.push({ at: s.tapUntil, state: { tapUntil: 0 } });
    if (s.at && old > ctx.now) out.push({ at: old, state: {} });
    return out.sort((a, b) => a.at - b.at); },
  render(ctx) {
    const tapping = ctx.state.tapUntil > ctx.now, f = ctx.family, S = sums(ctx), col = { ...root, align: "leading", spacing: 0 }, W = ctx.width - 40, H = ctx.height - 40;
    const big = fmt(S.total, ctx.locale), hero = (o = {}) => t(big, 34, "bold", { contentTransition: "numericText", accentable: true, ...o });
    if (!S.dates.length) return VStack({ ...col, align: "center", spacing: 8 }, Icon("eye", { font: 28, style: "duotone", fill: "#EFDD71", label: "Ogledi" }), t("Ogledi", 17, "semibold"),
      ctx.state.byTap ? main(ctx.state.tapUntil > ctx.now ? "Tapni znova" : "Naloži", "refresh") : second(ctx.loadError ? "Ni podatkov" : "Nalagam ogledi", 15));
    if (f === "small") return VStack(col,
      HStack({ height: 32, maxWidth: "infinity" }, tapping ? null : t("Ogledi", 17, "semibold", LEFT), again(ctx, "trailing")),
      hero({ minScale: 0.8 }), label(ctx, "zadnjih 7 dni", 13), Spacer({ minLength: 4 }), chart(ctx, S, 24, false));
    const head = (title, o) => HStack({ height: 32, maxWidth: "infinity", ...o }, t(title, 17, "semibold", LEFT), again(ctx, "trailing"));
    if (f === "medium") return VStack(col,
      HStack({ align: "top", spacing: 12, maxWidth: "infinity" }, VStack({ align: "leading", spacing: 2 }, label(ctx, "Ogledi · 7 dni"), hero({ fixedSize: true })), tapping ? Spacer({ minLength: 0 }) : chart(ctx, S, 56, false), again(ctx, "topTrailing")),
      Spacer({ minLength: 12 }),
      HStack({ spacing: 8, maxWidth: "infinity" }, S.per.map(p => HStack({ spacing: 6, ...LEFT }, dot(p), VStack({ align: "leading", spacing: 4 }, second(p.name, 13), t(fmt(p.total, ctx.locale), 13, "semibold", { monospacedDigit: true }))))));
    const heroBlock = VStack({ align: "leading", spacing: 2, margin: { vertical: 12 } }, label(ctx, "Skupaj"), HStack({ spacing: 8, align: "baseline" }, hero(), S.top ? second("največ " + S.top.name, 15) : null));
    const rows = h => VStack({ spacing: 0, maxWidth: "infinity" }, S.per.map(p => platRow(ctx, S, p, h)));
    const accounts = n => VStack({ align: "leading", spacing: 0, maxWidth: "infinity" }, t("Po profilih", 15, "semibold", { height: 28, ...LEFT }),
      S.accs.slice(0, n).map(a => HStack({ spacing: 10, height: 32, maxWidth: "infinity" }, dot(a.plat), t(a.name, 15, "regular", LEFT), second(a.plat.name, 13, { fixedSize: true }), t(fmt(a.v, ctx.locale), 15, "semibold", { monospacedDigit: true, width: 72, frameAlign: "trailing" }))));
    if (f === "extraWide") return VStack(col, head("Ogledi · zadnjih 7 dni"), HStack({ align: "top", spacing: 32, ...FULL },
      VStack({ align: "leading", spacing: 0, ...FULL }, heroBlock, chart(ctx, S, H - 32 - 87, true)),
      VStack({ align: "leading", spacing: 0, ...FULL, padding: { top: 12 } }, rows(36), Spacer({ minLength: 12 }), accounts(Math.min(5, Math.floor((H - 32 - 12 - 108 - 40) / 32))))));
    const xl = f === "extraLarge", nAcc = xl ? Math.min(5, S.accs.length) : 0, gh = H - 32 - 87 - 16 - 108 - (xl ? 16 + 28 + nAcc * 32 : 0);
    return VStack(col, head("Ogledi · zadnjih 7 dni"), heroBlock, chart(ctx, S, gh, true), Spacer({ minLength: 16 }), rows(36), xl ? Spacer({ minLength: 16 }) : null, xl ? accounts(nAcc) : null);
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const S = sums(ctx); return VStack({ spacing: 0 }, Icon("eye", { font: 17, label: "Ogledi" }), Text(S.dates.length ? fmt(S.total, ctx.locale) : "–", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const S = sums(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("Ogledi · 7 dni", { font: 15, weight: "semibold", lineLimit: 1 }), Text(S.dates.length ? fmt(S.total, ctx.locale) : "Ni podatkov", { font: 15, lineLimit: 1, minScale: 0.6 }),
      Text(S.top ? "Največ " + S.top.name : " ", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const S = sums(ctx); return Text("Ogledi 7 dni: " + (S.dates.length ? fmt(S.total, ctx.locale) : "–")); },
  },
};
