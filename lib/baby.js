/*
 * baby.js — the baby's details: defaults, checking what the phone page sends,
 * and the age, worked out for a given day. Shared by the mirror, node_helper
 * and the phone page (browser: window.BabyCore, Node: require).
 */
(function (root, factory) {
	if (typeof module === "object" && module.exports) module.exports = factory();
	else root.BabyCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	const DEFAULTS = {
		name: "",
		kicker: "", // the small caption above the name; empty: "Our little one" in the mirror's language
		birthDate: "", // YYYY-MM-DD
		city: "",
		measurements: [], // [{ date, weight (kg), length (cm), head (cm) }], oldest first; values "" when not measured
		milestones: [], // [{ date, text }], oldest first: development ("first smile")
		schedule: [], // [{ from: "HH:MM", to: "HH:MM" | "", kind, title }], the day plan, by start time
		tips: [], // [{ week, text }]: shown from that week of age on, until a later week has its own
		photos: [], // files in config/baby-mirror/, in the order they are shown; set by the uploads
		interval: 30, // seconds each photo stays, when there are several
		tint: 0.6 // how strongly the accent colours the photos, 0 – 1
	};
	const MAX_PHOTOS = 60;
	const INTERVALS = [10, 30, 60, 300, 900, 3600];

	const MAX = { measurements: 200, milestones: 100, schedule: 30, tips: 260 };
	// what a part of the day plan is: decides its icon, and what "next moments" looks for
	const KINDS = { sleep: "Sleep", awake: "Awake", feed: "Feeding", bath: "Bath", night: "Night", other: "Other" };

	const DATE = /^\d{4}-\d{2}-\d{2}$/;
	const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
	const PHOTO = /^photo-\d{10,16}\.(jpg|png|webp)$/;
	const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
	// tips may have several lines
	const lines = (v, max) => String(v ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").split("\n").map((l) => l.trim()).filter(Boolean).join("\n").slice(0, max);
	const isDate = (v) => DATE.test(v || "") && !Number.isNaN(Date.parse(v));
	const list = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object");
	// "3,9" -> "3.9"; anything that isn't a number becomes ""
	const decimal = (v) => {
		const s = text(v, 8).replace(",", ".");
		return /^\d{1,3}(\.\d{1,3})?$/.test(s) ? s : "";
	};

	/* Everything from the phone page or the file goes through here. */
	function sanitize (input) {
		const src = input && typeof input === "object" ? input : {};
		const out = Object.assign({}, DEFAULTS);
		out.name = text(src.name, 40);
		// the English default that used to be stored counts as "the default"
		out.kicker = src.kicker === "Our little one" ? "" : text(src.kicker, 40);
		out.city = text(src.city, 40);
		if (isDate(src.birthDate)) out.birthDate = src.birthDate;

		// measurements: a dated row with at least one value; one row per day (the last one given wins)
		let rows = list(src.measurements);
		// from before there was a history: one weight and length, taken at birth
		if (!rows.length && (src.weight || src.length) && out.birthDate) rows = [{ date: out.birthDate, weight: src.weight, length: src.length }];
		const byDate = {};
		for (const r of rows) {
			const m = { date: r.date, weight: decimal(r.weight), length: decimal(r.length), head: decimal(r.head) };
			if (isDate(m.date) && (m.weight || m.length || m.head)) byDate[m.date] = m;
		}
		out.measurements = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX.measurements);

		out.milestones = list(src.milestones)
			.map((m) => ({ date: m.date, text: text(m.text, 80) }))
			.filter((m) => isDate(m.date) && m.text)
			.sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX.milestones);

		out.schedule = list(src.schedule)
			.map((s) => ({ from: s.from, to: TIME.test(s.to) ? s.to : "", kind: KINDS[s.kind] ? s.kind : "other", title: text(s.title, 40) }))
			.filter((s) => TIME.test(s.from))
			.sort((a, b) => a.from.localeCompare(b.from)).slice(0, MAX.schedule);

		// tips: one entry per week (the last one given wins)
		const tips = {};
		for (const t of list(src.tips)) {
			const week = Math.round(Number(t.week));
			const body = lines(t.text, 600);
			if (Number.isFinite(week) && week >= 0 && week <= MAX.tips && body) tips[week] = { week, text: body };
		}
		out.tips = Object.values(tips).sort((a, b) => a.week - b.week);

		// one photo from before there could be several ("photo") comes first
		const photos = [src.photo, ...(Array.isArray(src.photos) ? src.photos : [])];
		out.photos = photos.filter((p, i) => PHOTO.test(p) && photos.indexOf(p) === i).slice(0, MAX_PHOTOS);
		if (INTERVALS.includes(Number(src.interval))) out.interval = Number(src.interval);
		const t = Number(src.tint);
		if (Number.isFinite(t)) out.tint = Math.min(1, Math.max(0, Math.round(t * 100) / 100));
		return out;
	}

	const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
	const DAY = 864e5;
	// whole days between two calendar dates, ignoring the clock and summer time
	const days = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);

	/*
	 * The words the module writes, in the mirror's language (MagicMirror's `language`).
	 * Units are [one, many].
	 */
	const TEXT = {
		en: {
			day: ["day", "days"], week: ["week", "weeks"], month: ["month", "months"], year: ["year", "years"],
			setBirth: "Set the birth date on the phone page", toGo: "to go", dayN: "day {n}", monthDay: "Happy month-day",
			atBirth: "At birth", at: "At {age}", baby: "Baby", kicker: "Our little one",
			age: "Age", length: "Length", weight: "Weight", bornIn: "Born {date} in {city}", born: "Born {date}",
			addBirth: "Add the birth date on the phone page: /MMM-BabyMirror",
			and: "and", daysOld: "{n} days old", dayOld: "1 day old",
			kinds: { sleep: "Sleep", awake: "Awake", feed: "Feeding", bath: "Bath", night: "Night", other: "Other" }
		},
		nl: {
			day: ["dag", "dagen"], week: ["week", "weken"], month: ["maand", "maanden"], year: ["jaar", "jaar"],
			setBirth: "Vul de geboortedatum in op de babypagina", toGo: "te gaan", dayN: "dag {n}", monthDay: "Fijne maandverjaardag",
			atBirth: "Bij geboorte", at: "Op {age}", baby: "Baby", kicker: "Onze kleine",
			age: "Leeftijd", length: "Lengte", weight: "Gewicht", bornIn: "Geboren op {date} in {city}", born: "Geboren op {date}",
			addBirth: "Vul de geboortedatum in op de babypagina: /MMM-BabyMirror",
			and: "en", daysOld: "{n} dagen oud", dayOld: "1 dag oud",
			kinds: { sleep: "Slapen", awake: "Wakker", feed: "Voeding", bath: "Badje", night: "Nacht", other: "Overig" }
		}
	};
	const LOCALES = { en: "en-GB", nl: "nl-NL" };
	/* "nl", "nl-NL" -> "nl"; anything else -> English */
	const langOf = (lang) => {
		const code = String(lang || "").toLowerCase().split(/[-_]/)[0];
		return TEXT[code] ? code : "en";
	};
	const words = (lang) => TEXT[langOf(lang)];
	const fill = (str, vars) => str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
	const unit = (lang, key, n) => words(lang)[key][n === 1 ? 0 : 1];
	const count = (lang, key, n) => `${n} ${unit(lang, key, n)}`;
	const kindLabel = (kind, lang) => words(lang).kinds[kind] || words(lang).kinds.other;

	/*
	 * The age on `today`: weeks under a month, months under two years, then years
	 * (as on the e-ink display). { num, unit, detail }
	 */
	function age (birthDate, today, lang) {
		const w = words(lang);
		if (!DATE.test(birthDate || "")) return { num: "0", unit: unit(lang, "month", 0), detail: w.setBirth };
		const [y, m, d] = birthDate.split("-").map(Number);
		const born = new Date(y, m - 1, d);
		if (born > today) {
			const left = days(today, born);
			return { num: String(left), unit: unit(lang, "day", left), detail: w.toGo };
		}
		let months = (today.getFullYear() - y) * 12 + (today.getMonth() - (m - 1));
		// the month-day not reached yet this month (born on the 31st: a short month's last day counts)
		if (today.getDate() < Math.min(d, new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate())) months -= 1;
		const total = days(born, today);
		if (months < 1) {
			const weeks = Math.floor(total / 7);
			return { num: String(weeks), unit: unit(lang, "week", weeks), detail: `${count(lang, "day", total % 7)} · ${fill(w.dayN, { n: total + 1 })}` };
		}
		if (months < 24) {
			// the last "month-day" (born on the 31st: the month's last day)
			const ay = y + Math.floor((m - 1 + months) / 12);
			const am = (m - 1 + months) % 12;
			const anchor = new Date(ay, am, Math.min(d, new Date(ay, am + 1, 0).getDate()));
			const since = days(anchor, today);
			const parts = [Math.floor(since / 7) && count(lang, "week", Math.floor(since / 7)), since % 7 && count(lang, "day", since % 7)].filter(Boolean);
			return { num: String(months), unit: unit(lang, "month", months), detail: parts.join(", ") || w.monthDay };
		}
		return { num: String(Math.floor(months / 12)), unit: unit(lang, "year", Math.floor(months / 12)), detail: count(lang, "month", months % 12) };
	}

	/* "2 September 2026" */
	function longDate (iso, locale) {
		if (!DATE.test(iso || "")) return "";
		const [y, m, d] = iso.split("-").map(Number);
		return new Date(y, m - 1, d).toLocaleDateString(locale || "en-GB", { day: "numeric", month: "long", year: "numeric" });
	}

	const dateOf = (iso) => {
		const [y, m, d] = iso.split("-").map(Number);
		return new Date(y, m - 1, d);
	};
	// "+0.85": the difference of two decimals, without float noise; "" when either is missing
	const delta = (a, b) => {
		if (!a || !b) return "";
		const d = Math.round((Number(a) - Number(b)) * 1000) / 1000;
		return `${d >= 0 ? "+" : "−"}${Math.abs(d)}`;
	};

	/* When a measurement was taken, said as an age: "At birth", "At 11 weeks", "At 3 months". */
	function takenAt (birthDate, date, lang) {
		if (!date) return "";
		if (!isDate(birthDate)) return longDate(date, LOCALES[langOf(lang)]);
		if (date === birthDate) return words(lang).atBirth;
		const a = age(birthDate, dateOf(date), lang);
		return fill(words(lang).at, { age: `${a.num} ${a.unit}` });
	}

	/*
	 * Growth: the latest value of each measure, and how much it changed since the
	 * measurement before (of that same measure). { weight: { value, delta, date, at }, length, head, last }
	 */
	function growth (b, lang) {
		const out = {};
		for (const key of ["weight", "length", "head"]) {
			const rows = b.measurements.filter((m) => m[key]);
			const now = rows[rows.length - 1];
			const before = rows[rows.length - 2];
			out[key] = now ? { value: now[key], delta: before ? delta(now[key], before[key]) : "", date: now.date, at: takenAt(b.birthDate, now.date, lang), since: before ? before.date : "" } : null;
		}
		const last = b.measurements[b.measurements.length - 1];
		out.last = last ? { date: last.date, at: takenAt(b.birthDate, last.date, lang) } : null;
		out.count = b.measurements.length;
		return out;
	}

	/* What the mirror draws (MMM-Studio's "baby" shape), for `today`. */
	function view (baby, today, { lang, locale, photoBase } = {}) {
		const b = sanitize(baby);
		const w = words(lang);
		locale = locale || LOCALES[langOf(lang)];
		const photos = b.photos.map((p) => `${photoBase || "/MMM-BabyMirror/photo"}/${p}`);
		const g = growth(b, lang);
		const ageDays = isDate(b.birthDate) ? days(dateOf(b.birthDate), today) : null;
		const week = ageDays != null && ageDays >= 0 ? Math.floor(ageDays / 7) : null;
		// this week's tips: the latest entry for this week of age or an earlier one
		const tip = week == null ? null : b.tips.filter((t) => t.week <= week).pop() || null;
		return {
			name: b.name || w.baby,
			kicker: b.kicker || w.kicker,
			city: b.city,
			birthDate: b.birthDate,
			born: longDate(b.birthDate, locale) || "—",
			age: age(b.birthDate, today, lang),
			ageDays, // days since birth (80 on day 81)
			// the age in weeks and days, and in days: "11 weeks and 4 days", "80 days old"
			weeksText: ageDays != null && ageDays >= 0 ? [Math.floor(ageDays / 7) && count(lang, "week", Math.floor(ageDays / 7)), ageDays % 7 && count(lang, "day", ageDays % 7)].filter(Boolean).join(` ${w.and} `) || count(lang, "day", 0) : "",
			daysText: ageDays != null && ageDays >= 0 ? (ageDays === 1 ? w.dayOld : fill(w.daysOld, { n: ageDays })) : "",
			week, // whole weeks of age
			// the latest measurements, for the stats (weight and length may come from different days)
			length: g.length?.value || "",
			weight: g.weight?.value || "",
			measured: g.weight?.at || g.length?.at || "",
			growth: g,
			measurements: b.measurements,
			milestones: b.milestones.map((m) => ({ ...m, when: longDate(m.date, locale), at: takenAt(b.birthDate, m.date, lang) })),
			schedule: b.schedule.map((s) => ({ ...s, label: s.title || kindLabel(s.kind, lang) })),
			tips: tip ? { week: tip.week, items: tip.text.split("\n") } : null,
			photos, // URLs, shown in turn
			photo: photos[0] || "", // the first, for anything that shows one
			interval: b.interval,
			tint: b.tint,
			ready: Boolean(b.birthDate),
			lang: langOf(lang), // for the module's own view (infoHtml)
			bornLine: b.city ? fill(w.bornIn, { date: longDate(b.birthDate, locale) || "—", city: b.city }) : fill(w.born, { date: longDate(b.birthDate, locale) || "—" })
		};
	}

	const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));

	/* The e-ink display's info view, as HTML (css/MMM-BabyMirror.css): the module by itself and the phone page's preview. */
	function infoHtml (v) {
		const w = words(v.lang);
		const [whole, frac] = String(v.weight || "").split(".");
		const stat = (label, num, unit, detail) => `
			<div class="mbm-stat">
				<div class="mbm-kicker">${label}</div>
				<div class="mbm-num"><b>${num}</b><em>${unit}</em></div>
				<div class="mbm-detail">${esc(detail)}</div>
			</div>`;
		return `
			<div class="mbm-head">
				<div class="mbm-kicker">${esc(v.kicker)}</div>
				<div class="mbm-name">${esc(v.name)}</div>
				<div class="mbm-born"><i></i><span>${esc(v.bornLine)}</span><i></i></div>
			</div>
			${v.ready ? `<div class="mbm-stats">
				${stat(w.age, esc(v.age.num), esc(v.age.unit), v.age.detail)}
				<i class="mbm-div"></i>
				${stat(w.length, esc(v.length || "—"), "cm", v.measured)}
				<i class="mbm-div"></i>
				${stat(w.weight, `${esc(whole || "—")}${frac ? `<span class="mbm-dec"></span>${esc(frac)}` : ""}`, "kg", v.measured)}
			</div>` : `<div class="mbm-detail">${esc(w.addBirth)}</div>`}`;
	}

	return { DEFAULTS, PHOTO, MAX_PHOTOS, INTERVALS, KINDS, MAX, LOCALES, langOf, kindLabel, sanitize, age, longDate, takenAt, growth, view, infoHtml };
});
