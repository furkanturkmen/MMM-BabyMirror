/* global Module, BabyCore */
/*
 * MMM-BabyMirror — the baby's name, age (counting up every day), length,
 * weight and a photo, after the "Baby X" e-ink display.
 *
 * - The details are entered on a phone page: http://<mirror>:<port>/MMM-BabyMirror
 *   (saved by node_helper in MagicMirror's config/ folder, never in config.js).
 * - Draws itself in any position (the stats), and hands its data to MMM-Studio
 *   as the "baby" shape, so MMM-Studio's Baby and Baby photo tiles can draw it.
 */
Module.register("MMM-BabyMirror", {
	defaults: {
		locale: "" // date format ("2 September 2026"); empty: MagicMirror's own `locale`
	},

	// MMM-Studio reads this to know what the module offers (lib/shapes.js there)
	studioProvides: ["baby"],

	getScripts () {
		return [this.file("lib/baby.js")];
	},

	getStyles () {
		return [this.file("css/MMM-BabyMirror.css")];
	},

	start () {
		this.baby = null; // the saved details (not this.data: MagicMirror uses that)
		this.sendSocketNotification("BABY_HELLO");
		this.atMidnight();
	},

	/* The age changes at midnight: draw and hand over again then. */
	atMidnight () {
		const now = new Date();
		const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
		clearTimeout(this.midnight);
		this.midnight = setTimeout(() => {
			this.refresh();
			this.atMidnight();
		}, next - now);
	},

	/* What the mirror shows, in MagicMirror's language (config.js `language`) */
	view () {
		const mm = typeof config !== "undefined" ? config : {}; // eslint-disable-line no-undef
		return BabyCore.view(this.baby, new Date(), { lang: mm.language, locale: this.config.locale || mm.locale });
	},

	refresh () {
		if (!this.baby) return;
		this.sendNotification("STUDIO_PROVIDE", { shape: "baby", data: this.view() });
		this.updateDom(300);
	},

	socketNotificationReceived (notification, payload) {
		if (notification === "BABY_DATA") {
			this.baby = payload;
			this.refresh();
		}
	},

	notificationReceived (notification) {
		// MMM-Studio may have set up after our data came: hand it over again
		if (notification === "DOM_OBJECTS_CREATED" && this.baby) this.sendNotification("STUDIO_PROVIDE", { shape: "baby", data: this.view() });
	},

	/* By itself: the e-ink display's info view. */
	getDom () {
		const root = document.createElement("div");
		root.className = "mbm";
		if (!this.baby) {
			root.innerHTML = "<div class=\"mbm-kicker\">Loading…</div>";
			return root;
		}
		root.innerHTML = BabyCore.infoHtml(this.view());
		return root;
	}
});
