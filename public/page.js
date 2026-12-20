/*
 * Phone page: fill in the baby's details and the lists (growth, development,
 * day plan, tips); Save sends them to the mirror.
 * Photos are shrunk on the phone (max 1600 px, JPEG) and saved right away, one
 * after the other; removing one or moving it earlier is saved right away too.
 * The page speaks the mirror's language (MagicMirror's `language`, from the API).
 */
(function () {
	"use strict";
	const B = window.BabyCore;
	const API = "/MMM-BabyMirror/api";
	const form = document.getElementById("form");
	const $ = (id) => document.getElementById(id);
	const FIELDS = ["name", "birthDate", "city", "kicker", "interval", "tint"];
	// the lists, as typed (checked by BabyCore.sanitize on the way to the mirror)
	const LISTS = ["measurements", "milestones", "schedule", "tips"];
	let lists = { measurements: [], milestones: [], schedule: [], tips: [] };
	let saved = null; // what the mirror has
	let pinRequired = false;
	let lang = "en";
	let locale = "";
	let note = null; // a message over the save state ({ text, error }) until the next edit
	let dirty = false; // the form differs from what the mirror has
	let undo = null; // the last deleted row, for the toast: { name, i, row, timer }
	const open = new Set(); // day plan entries shown with their fields (the entry objects in `lists`)

	/* Dutch for every text on this page; keys are the English text (also in page.html). */
	const NL = {
		"Baby on the mirror": "Baby op de spiegel",
		"On the mirror": "Op de spiegel",
		"Save": "Opslaan",
		"Name": "Naam",
		"Birth date": "Geboortedatum",
		"Born in": "Geboren in",
		"Caption above the name": "Onderschrift boven de naam",
		"Growth": "Groei",
		"Every measurement with its date. Leave a box empty when it wasn't measured. The mirror shows the latest values and how much they changed since the measurement before.": "Elke meting met de datum. Laat een vakje leeg als het niet gemeten is. De spiegel toont de laatste waarden en hoeveel ze veranderd zijn sinds de meting ervoor.",
		"Add a measurement": "Meting toevoegen",
		"Development": "Ontwikkeling",
		"Milestones with their date, like \"First smile\" or \"Rolls over\".": "Mijlpalen met de datum, zoals \"Eerste lachje\" of \"Rolt om\".",
		"Add a milestone": "Mijlpaal toevoegen",
		"Day plan": "Dagplanning",
		"The same every day. The mirror ticks off what's done, marks what's on now, and counts down to the next feeding and sleep.": "Elke dag hetzelfde. De spiegel vinkt af wat geweest is, laat zien wat er nu is en telt af naar de volgende voeding en slaap.",
		"Add to the day": "Toevoegen aan de dag",
		"Tips": "Tips",
		"One line per tip. Tips for a week show from that week of age on, until a later week has its own. Week": "Eén regel per tip. Tips voor een week staan er vanaf die leeftijdsweek, tot een latere week eigen tips heeft. Nu week",
		"now.": ".",
		"Add tips for a week": "Tips voor een week toevoegen",
		"Photos": "Foto's",
		"Photos on the mirror, in the order they are shown": "Foto's op de spiegel, in de volgorde waarin ze getoond worden",
		"Add photos": "Foto's toevoegen",
		"Saved right away, and shown in turn in black and white with the mirror's accent colour over them. Choose several at once if you like.": "Wordt meteen opgeslagen en om de beurt getoond, in zwart-wit met de accentkleur van de spiegel eroverheen. Je kunt er meerdere tegelijk kiezen.",
		"Next photo after": "Volgende foto na",
		"10 seconds": "10 seconden",
		"30 seconds": "30 seconden",
		"1 minute": "1 minuut",
		"5 minutes": "5 minuten",
		"15 minutes": "15 minuten",
		"1 hour": "1 uur",
		"Colour over the photos ·": "Kleur over de foto's ·",
		"PIN": "Pincode",
		"The mirror asks for a PIN before saving": "De spiegel vraagt een pincode voor het opslaan",
		"Preview · as on the mirror": "Voorbeeld · zoals op de spiegel",
		"Colours and fonts follow the mirror's theme.": "Kleuren en lettertypes volgen het thema van de spiegel.",
		"Where it sits on the mirror, you choose in Studio →": "Waar het op de spiegel staat, kies je in Studio →",
		// rows
		"Date": "Datum",
		"Head cm": "Hoofd cm",
		"Weight in kg, measurement {n}": "Gewicht in kg, meting {n}",
		"Length in cm, measurement {n}": "Lengte in cm, meting {n}",
		"Head in cm, measurement {n}": "Hoofd in cm, meting {n}",
		"What": "Wat",
		"First smile": "Eerste lachje",
		"From": "Van",
		"To": "Tot",
		"Name (optional)": "Naam (mag leeg)",
		"Week": "Week",
		"One tip per line": "Eén tip per regel",
		"Delete": "Verwijderen",
		"Deleted": "Verwijderd",
		"Undo": "Ongedaan maken",
		"No time yet": "Nog geen tijd",
		// photos
		"Photo {n}": "Foto {n}",
		"Show photo {n} earlier": "Foto {n} eerder tonen",
		"Remove photo {n}": "Foto {n} weghalen",
		"Uploading…": "Uploaden…",
		"Uploading photo {i} of {n}…": "Foto {i} van {n} uploaden…",
		"Uploading the photo…": "Foto uploaden…",
		"{n} photos saved · on the mirror now": "{n} foto's opgeslagen · staan nu op de spiegel",
		"Photo saved · on the mirror now": "Foto opgeslagen · staat nu op de spiegel",
		"Photo removed": "Foto weggehaald",
		"Order saved": "Volgorde opgeslagen",
		"Couldn't read that photo": "Die foto kon niet gelezen worden",
		"Couldn't read that photo. Try a JPEG or PNG.": "Die foto kon niet gelezen worden. Probeer een JPEG of PNG.",
		// status and errors (some come from the server)
		"All saved": "Alles bewaard",
		"Not saved": "Niet bewaard",
		"Not saved: {e}": "Niet bewaard: {e}",
		"Saving…": "Bewaren…",
		"Saved · on the mirror now": "Bewaard · staat nu op de spiegel",
		"Can't reach the mirror. Is this phone on the same network?": "De spiegel is niet bereikbaar. Zit deze telefoon op hetzelfde netwerk?",
		"Wrong PIN": "Verkeerde pincode",
		"The mirror answered {s}": "De spiegel antwoordde {s}",
		"Up to 60 photos: remove one first": "Maximaal 60 foto's: haal er eerst een weg",
		"That photo isn't there (any more)": "Die foto is er niet (meer)",
		"Send a JPEG, PNG or WebP image": "Stuur een JPEG-, PNG- of WebP-afbeelding",
		"Could not save": "Opslaan lukte niet",
		"Could not save the photo": "De foto opslaan lukte niet"
	};
	const tr = (s, v) => {
		let out = (lang === "nl" && NL[s]) || s;
		if (v) out = out.replace(/\{(\w+)\}/g, (m, k) => (v[k] === undefined ? m : String(v[k])));
		return out;
	};

	/* The fixed text in page.html: every text and placeholder / aria-label that has a translation. */
	function translatePage () {
		document.documentElement.lang = lang;
		document.title = tr(document.title);
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const key = n.data.trim();
			if (key && NL[key] !== undefined && lang === "nl") n.data = n.data.replace(key, NL[key]);
		}
		for (const el of document.querySelectorAll("[placeholder], [aria-label]")) {
			for (const a of ["placeholder", "aria-label"]) if (el.hasAttribute(a)) el.setAttribute(a, tr(el.getAttribute(a)));
		}
		field("kicker").placeholder = B.view({}, new Date(), { lang }).kicker; // the default caption, in this language
	}

	const store = {
		get: () => { try { return sessionStorage.getItem("baby-pin") || ""; } catch { return ""; } },
		set: (v) => { try { sessionStorage.setItem("baby-pin", v); } catch { /* private mode */ } }
	};
	const pin = () => $("f-pin").value || store.get();

	/* The line above Save: a message when there is one, else whether everything is on the mirror. */
	function status (text, error) {
		note = text ? { text: tr(text), error: Boolean(error) } : null;
		showState();
	}
	function showState () {
		const el = $("status");
		el.textContent = note ? note.text : dirty ? tr("Not saved") : saved ? tr("All saved") : "";
		el.dataset.state = note ? (note.error ? "error" : "note") : dirty ? "dirty" : "clean";
	}

	// by name attribute: form.elements.length is the number of fields, not the Length field
	const field = (k) => form.querySelector(`[name="${k}"]`);

	function values () {
		const out = {};
		for (const k of FIELDS) out[k] = field(k).value;
		out.tint = Number(out.tint);
		out.interval = Number(out.interval);
		for (const name of LISTS) out[name] = lists[name];
		return out;
	}

	function fill (baby) {
		for (const k of FIELDS) field(k).value = baby[k] ?? "";
		lists = JSON.parse(JSON.stringify(Object.fromEntries(LISTS.map((n) => [n, baby[n] || []]))));
		renderLists();
		showPhotos();
		update();
	}

	/* The photos as thumbnails, in the mirror's order: move one earlier, or remove it. */
	function showPhotos (uploading = 0) {
		const list = saved?.photos || [];
		$("photo-count").textContent = list.length ? `· ${list.length}` : "";
		$("photos").innerHTML = list.map((name, i) => `
			<li class="ph">
				<img src="/MMM-BabyMirror/photo/${name}" alt="${tr("Photo {n}", { n: i + 1 })}" loading="lazy">
				<i class="tint" aria-hidden="true"></i>
				<span class="n">${i + 1}</span>
				<div class="acts">
					<button type="button" data-earlier="${name}" aria-label="${tr("Show photo {n} earlier", { n: i + 1 })}" ${i ? "" : "disabled"}>‹</button>
					<button type="button" data-remove="${name}" aria-label="${tr("Remove photo {n}", { n: i + 1 })}">×</button>
				</div>
			</li>`).join("") + `<li class="ph is-busy">${tr("Uploading…")}</li>`.repeat(uploading);
		paintTint();
	}

	const esc = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
	const today = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	};

	/* One editable row per entry; typing changes `lists`, adding or removing a row redraws. */
	const ROW = {
		measurements: (r, i) => `
			<label class="date">${tr("Date")}<input class="fld" type="date" data-k="date" value="${esc(r.date)}"></label>
			<label>kg<input class="fld" data-k="weight" data-num inputmode="decimal" placeholder="—" value="${esc(r.weight)}" aria-label="${tr("Weight in kg, measurement {n}", { n: i + 1 })}"></label>
			<label>cm<input class="fld" data-k="length" data-num inputmode="decimal" placeholder="—" value="${esc(r.length)}" aria-label="${tr("Length in cm, measurement {n}", { n: i + 1 })}"></label>
			<label>${tr("Head cm")}<input class="fld" data-k="head" data-num inputmode="decimal" placeholder="—" value="${esc(r.head)}" aria-label="${tr("Head in cm, measurement {n}", { n: i + 1 })}"></label>`,
		milestones: (r) => `
			<label>${tr("Date")}<input class="fld" type="date" data-k="date" value="${esc(r.date)}"></label>
			<label class="text">${tr("What")}<input class="fld" data-k="text" maxlength="80" placeholder="${tr("First smile")}" value="${esc(r.text)}"></label>`,
		schedule: (r) => `
			<label>${tr("From")}<input class="fld" type="time" data-k="from" value="${esc(r.from)}"></label>
			<label>${tr("To")}<input class="fld" type="time" data-k="to" value="${esc(r.to)}"></label>
			<label class="what">${tr("What")}<select class="fld" data-k="kind">${Object.keys(B.KINDS).map((k) => `<option value="${k}" ${r.kind === k ? "selected" : ""}>${esc(B.kindLabel(k, lang))}</option>`).join("")}</select></label>
			<label class="title">${tr("Name (optional)")}<input class="fld" data-k="title" maxlength="40" placeholder="${esc(B.kindLabel(r.kind, lang))}" value="${esc(r.title)}"></label>`,
		tips: (r) => `
			<label>${tr("Week")}<input class="fld" type="number" min="0" max="260" inputmode="numeric" data-k="week" value="${esc(r.week)}"></label>
			<label class="text">${tr("Tips")}<textarea class="fld" data-k="text" rows="3" placeholder="${tr("One tip per line")}">${esc(r.text)}</textarea></label>`
	};

	const del = () => `<button type="button" class="x" data-remove-row aria-label="${tr("Delete")}" title="${tr("Delete")}">×</button>`;

	/* A day plan entry in one line: "08:00–10:00 · Sleep · Nap 1". */
	function summary (r) {
		const time = r.from ? `${r.from}${r.to ? `–${r.to}` : ""}` : tr("No time yet");
		return [time, B.kindLabel(r.kind, lang), String(r.title ?? "").trim()].filter(Boolean).map(esc).join(" · ");
	}

	function renderLists () {
		for (const name of LISTS) {
			const box = form.querySelector(`.rows[data-list="${name}"]`);
			box.innerHTML = lists[name].map((r, i) => name === "schedule" ? `
				<details class="row" data-list="${name}" data-i="${i}" ${open.has(r) ? "open" : ""}>
					<summary class="sum">${summary(r)}</summary>
					<div class="fields">${ROW[name](r, i)}${del()}</div>
				</details>` : `
				<div class="row" data-list="${name}" data-i="${i}">${ROW[name](r, i)}${del()}</div>`).join("");
		}
	}

	function addRow (name) {
		const last = lists[name][lists[name].length - 1];
		const week = B.view(B.sanitize(values()), new Date()).week ?? 0;
		const blank = {
			measurements: { date: today(), weight: "", length: "", head: "" },
			milestones: { date: today(), text: "" },
			schedule: { from: last?.to || "08:00", to: "", kind: "sleep", title: "" },
			tips: { week, text: "" }
		}[name];
		lists[name].push(blank);
		if (name === "schedule") open.add(blank); // a new entry opens with its fields
		renderLists();
		const rows = form.querySelectorAll(`.rows[data-list="${name}"] .row`);
		rows[rows.length - 1]?.querySelector("input, select, textarea")?.focus();
		update();
	}

	form.addEventListener("click", (e) => {
		const add = e.target.closest("[data-add]");
		if (add) return addRow(add.dataset.add);
		const remove = e.target.closest("[data-remove-row]");
		if (remove) {
			const row = remove.closest(".row");
			const name = row.dataset.list;
			const i = Number(row.dataset.i);
			forget();
			undo = { name, i, row: lists[name].splice(i, 1)[0] };
			renderLists();
			note = null;
			update();
			showToast();
			form.querySelector(`[data-add="${name}"]`).focus();
		}
	});

	/* "Deleted · Undo" for six seconds; Undo puts the row back where it was. */
	function showToast () {
		$("toast-text").textContent = tr("Deleted");
		$("toast").hidden = false;
		undo.timer = setTimeout(forget, 6000);
	}
	function forget () {
		if (undo) clearTimeout(undo.timer);
		undo = null;
		$("toast").hidden = true;
	}
	$("undo").addEventListener("click", () => {
		if (!undo) return;
		const { name, i, row } = undo;
		forget();
		const at = Math.min(i, lists[name].length);
		lists[name].splice(at, 0, row);
		renderLists();
		note = null;
		update();
		form.querySelector(`.rows[data-list="${name}"] .row[data-i="${at}"] :is(summary, input, select, textarea)`)?.focus();
	});

	// typing in a row: into `lists` (before the form's own handler redraws the preview)
	function rowEdit (e) {
		const row = e.target.closest(".row");
		if (!row || !e.target.dataset.k) return;
		const r = lists[row.dataset.list][Number(row.dataset.i)];
		r[e.target.dataset.k] = e.target.value;
		if (row.dataset.list === "schedule") row.querySelector(".sum").innerHTML = summary(r);
	}
	form.addEventListener("input", rowEdit, true);
	form.addEventListener("change", rowEdit, true);
	// remember which day plan entries are open, so adding or deleting another keeps them so
	form.addEventListener("toggle", (e) => {
		if (!e.target.matches?.("details.row")) return;
		const r = lists.schedule[Number(e.target.dataset.i)];
		if (e.target.open) open.add(r); else open.delete(r);
	}, true);

	function paintTint () {
		const t = B.sanitize(values()).tint;
		for (const el of $("photos").querySelectorAll(".tint")) el.style.opacity = String(t);
	}

	/* Preview, tint, unsaved marker, and fields the mirror won't take. */
	function update () {
		const v = values();
		const clean = B.sanitize({ ...v, photos: saved?.photos });
		for (const el of form.querySelectorAll("[data-num]")) el.setAttribute("aria-invalid", String(Boolean(el.value.trim()) && !/^\d{1,3}([.,]\d{1,3})?$/.test(el.value.trim())));
		const week = B.view(clean, new Date()).week;
		for (const el of form.querySelectorAll("[data-week]")) el.textContent = week ?? "–";
		$("tint-out").textContent = `${Math.round(clean.tint * 100)}%`;
		paintTint();
		$("preview").innerHTML = `<div class="mbm">${B.infoHtml(B.view(clean, new Date(), { lang, locale }))}</div>`;
		dirty = !saved || JSON.stringify(clean) !== JSON.stringify(saved);
		$("save").disabled = Boolean(saved) && !dirty;
		showState();
	}

	async function call (method, url, body, headers) {
		let res;
		try {
			res = await fetch(url, { method, body, headers: { ...headers, "X-Pin": pin() }, cache: "no-store" });
		} catch {
			throw new Error(tr("Can't reach the mirror. Is this phone on the same network?"));
		}
		const json = await res.json().catch(() => ({}));
		if (res.status === 403) {
			$("pin-box").hidden = false;
			$("f-pin").focus();
			throw new Error(tr("Wrong PIN"));
		}
		if (!res.ok) throw new Error(json.error ? tr(json.error) : tr("The mirror answered {s}", { s: res.status }));
		if (pin()) store.set(pin());
		return json;
	}

	async function load () {
		try {
			const res = await fetch(API, { cache: "no-store" });
			const json = await res.json();
			saved = json.baby;
			pinRequired = json.pinRequired;
			lang = json.language || "en";
			locale = json.locale || "";
			translatePage();
			$("pin-box").hidden = !pinRequired;
			if (pinRequired) $("f-pin").value = store.get();
			fill(saved);
			status("");
			studioLink();
		} catch {
			status("Can't reach the mirror. Is this phone on the same network?", true);
		}
	}

	/* The link to MMM-Studio's own page, only when Studio is there. */
	async function studioLink () {
		try {
			const res = await fetch("/MMM-Studio/settings", { method: "HEAD", cache: "no-store" });
			$("studio-link").hidden = !res.ok;
		} catch { /* no Studio */ }
	}

	// an edit replaces whatever message was showing with the save state
	function edited (e) {
		if (e.target.type === "file") return;
		note = null;
		update();
	}
	form.addEventListener("input", edited);
	form.addEventListener("change", edited);
	form.addEventListener("submit", async (e) => {
		e.preventDefault();
		$("save").disabled = true;
		forget();
		status("Saving…");
		try {
			const json = await call("POST", API, JSON.stringify({ baby: values(), pin: pin() }), { "Content-Type": "application/json" });
			saved = json.baby;
			open.clear();
			fill(saved); // shows what the mirror kept (a weight like "3,9" becomes "3.9")
			status("Saved · on the mirror now");
		} catch (err) {
			update();
			status(tr("Not saved: {e}", { e: err.message }), true);
		}
	});

	/* A photo from the phone, shrunk to at most 1600 px on its long side, as JPEG. */
	async function shrink (file) {
		const url = URL.createObjectURL(file);
		try {
			const img = new Image();
			img.src = url;
			await img.decode();
			const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
			const canvas = document.createElement("canvas");
			canvas.width = Math.round(img.naturalWidth * k);
			canvas.height = Math.round(img.naturalHeight * k);
			canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
			return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(tr("Couldn't read that photo")))), "image/jpeg", 0.86));
		} catch {
			throw new Error(tr("Couldn't read that photo. Try a JPEG or PNG."));
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	$("f-photo").addEventListener("change", async (e) => {
		const files = [...e.target.files];
		e.target.value = "";
		let left = files.length;
		let failed = 0;
		for (const file of files) {
			showPhotos(left);
			status(files.length > 1 ? tr("Uploading photo {i} of {n}…", { i: files.length - left + 1, n: files.length }) : "Uploading the photo…");
			try {
				const blob = await shrink(file);
				const json = await call("POST", `${API}/photo`, blob, { "Content-Type": "image/jpeg" });
				saved = { ...saved, photos: json.baby.photos };
			} catch (err) {
				failed++;
				status(err.message, true);
				if (err.message === tr("Wrong PIN") || err.message === tr("Up to 60 photos: remove one first")) break;
			}
			left--;
		}
		showPhotos();
		update();
		if (!failed) status(files.length > 1 ? tr("{n} photos saved · on the mirror now", { n: files.length }) : "Photo saved · on the mirror now");
	});

	$("photos").addEventListener("click", async (e) => {
		const remove = e.target.closest("[data-remove]")?.dataset.remove;
		const earlier = e.target.closest("[data-earlier]")?.dataset.earlier;
		if (!remove && !earlier) return;
		try {
			let json;
			if (remove) {
				json = await call("DELETE", `${API}/photo/${encodeURIComponent(remove)}`);
			} else {
				// only the order changes: the other fields (maybe being edited) are left as they are on the mirror
				const order = saved.photos.slice();
				const i = order.indexOf(earlier);
				[order[i - 1], order[i]] = [order[i], order[i - 1]];
				json = await call("POST", API, JSON.stringify({ baby: { photos: order }, pin: pin() }), { "Content-Type": "application/json" });
			}
			saved = { ...saved, photos: json.baby.photos };
			status(remove ? "Photo removed" : "Order saved");
		} catch (err) {
			status(err.message, true);
		}
		showPhotos();
		update();
	});

	load();
})();
