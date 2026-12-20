/*
 * Server side of MMM-BabyMirror: keeps the baby's details and the photos.
 *
 * - Details in config/baby-mirror.json, the photos in config/baby-mirror/
 *   (MagicMirror's config folder: never in this repo, never in config.js).
 * - Every change is checked (lib/baby.js sanitize), saved and sent to every mirror.
 * - For the phone page, on MagicMirror's own server (LAN only through its ipWhitelist):
 *     GET    /MMM-BabyMirror               the phone page (public/)
 *     GET    /MMM-BabyMirror/api           { baby, pinRequired }
 *     POST   /MMM-BabyMirror/api           { baby, pin? }      partial: only the fields given change
 *     POST   /MMM-BabyMirror/api/photo     add a photo: the image itself (JPEG, PNG or WebP), PIN in X-Pin
 *     DELETE /MMM-BabyMirror/api/photo/<file>  remove one, PIN in X-Pin
 *     GET    /MMM-BabyMirror/photo/<file>  the photo
 *   Optional settingsPin in the module's config.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const NodeHelper = require("node_helper");
const Log = require("logger");
const BabyCore = require("./lib/baby.js");

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

module.exports = NodeHelper.create({
	start () {
		const root = global.root_path || path.resolve(__dirname, "..", "..");
		this.file = path.join(root, "config", "baby-mirror.json");
		this.photoDir = path.join(root, "config", "baby-mirror");
		this.baby = this.load();
		this.registerApi();
	},

	load () {
		try {
			return BabyCore.sanitize(JSON.parse(fs.readFileSync(this.file, "utf8")));
		} catch (err) {
			if (err.code !== "ENOENT") Log.warn(`ignoring unreadable ${this.file}: ${err.message}`);
			return BabyCore.sanitize({});
		}
	},

	save (next) {
		this.baby = BabyCore.sanitize(next);
		// write then rename, so a crash mid-write never leaves half a file
		const tmp = `${this.file}.tmp`;
		fs.writeFileSync(tmp, `${JSON.stringify(this.baby, null, 2)}\n`);
		fs.renameSync(tmp, this.file);
		this.sendSocketNotification("BABY_DATA", this.baby);
		return this.baby;
	},

	socketNotificationReceived (notification) {
		if (notification === "BABY_HELLO") this.sendSocketNotification("BABY_DATA", this.baby);
	},

	moduleConfig () {
		const entry = (global.config?.modules || []).find((m) => m.module === this.name);
		return entry?.config || {};
	},

	pinOk (given) {
		const pin = String(this.moduleConfig().settingsPin || "");
		if (!pin) return true;
		const a = Buffer.from(String(given || ""));
		const b = Buffer.from(pin);
		return a.length === b.length && crypto.timingSafeEqual(a, b);
	},

	removePhoto (name) {
		if (!name || !BabyCore.PHOTO.test(name)) return;
		fs.rm(path.join(this.photoDir, name), { force: true }, () => {});
	},

	registerApi () {
		const api = express.Router();

		api.get("/", (req, res) => {
			res.set("Cache-Control", "no-store");
			res.json({ baby: this.baby, pinRequired: Boolean(this.moduleConfig().settingsPin), language: BabyCore.langOf(global.config?.language), locale: this.moduleConfig().locale || global.config?.locale || "" });
		});

		api.post("/", express.json({ limit: "256kb" }), (req, res) => {
			if (!this.pinOk(req.body?.pin)) return res.status(403).json({ error: "Wrong PIN" });
			if (!req.body || typeof req.body.baby !== "object") return res.status(400).json({ error: "Expected { baby }" });
			try {
				// photos are added and removed through /photo only; here they may only be put in another order
				const order = Array.isArray(req.body.baby.photos) ? req.body.baby.photos : [];
				const same = order.length === this.baby.photos.length && this.baby.photos.every((p) => order.includes(p));
				const next = { ...this.baby, ...req.body.baby, photos: same ? order : this.baby.photos };
				delete next.photo;
				res.json({ baby: this.save(next) });
			} catch (err) {
				Log.error(`save failed: ${err.message}`);
				res.status(500).json({ error: "Could not save" });
			}
		});

		api.post("/photo", express.raw({ type: Object.keys(TYPES), limit: "12mb" }), (req, res) => {
			if (!this.pinOk(req.get("X-Pin"))) return res.status(403).json({ error: "Wrong PIN" });
			const ext = TYPES[(req.get("Content-Type") || "").split(";")[0].trim()];
			if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "Send a JPEG, PNG or WebP image" });
			if (this.baby.photos.length >= BabyCore.MAX_PHOTOS) return res.status(400).json({ error: `Up to ${BabyCore.MAX_PHOTOS} photos: remove one first` });
			try {
				fs.mkdirSync(this.photoDir, { recursive: true });
				// unique even for several uploads within one millisecond
				let name;
				do name = `photo-${Date.now()}${Math.floor(Math.random() * 100).toString().padStart(2, "0")}.${ext}`;
				while (fs.existsSync(path.join(this.photoDir, name)));
				fs.writeFileSync(path.join(this.photoDir, name), req.body);
				res.json({ baby: this.save({ ...this.baby, photos: [...this.baby.photos, name] }) });
			} catch (err) {
				Log.error(`photo upload failed: ${err.message}`);
				res.status(500).json({ error: "Could not save the photo" });
			}
		});

		api.delete("/photo/:file", (req, res) => {
			if (!this.pinOk(req.get("X-Pin"))) return res.status(403).json({ error: "Wrong PIN" });
			const name = req.params.file;
			if (!this.baby.photos.includes(name)) return res.status(404).json({ error: "That photo isn't there (any more)" });
			res.json({ baby: this.save({ ...this.baby, photos: this.baby.photos.filter((p) => p !== name) }) });
			this.removePhoto(name);
		});

		this.expressApp.use(`/${this.name}/api`, api);

		this.expressApp.get(`/${this.name}/photo/:file`, (req, res) => {
			if (!BabyCore.PHOTO.test(req.params.file)) return res.sendStatus(404);
			// a new photo gets a new name, so a photo never changes: cache it
			res.set("Cache-Control", "public, max-age=31536000, immutable");
			res.sendFile(path.join(this.photoDir, req.params.file), (err) => {
				if (err && !res.headersSent) res.sendStatus(404);
			});
		});

		// the phone page; its files get ?v=<when this server started>, so a phone never keeps an old copy
		this.expressApp.get(`/${this.name}`, (req, res) => {
			res.set("Cache-Control", "no-store");
			const version = this.startedAt ??= Date.now().toString(36);
			const html = fs.readFileSync(path.join(__dirname, "public", "page.html"), "utf8")
				.replace(/((?:src|href)="\/modules\/MMM-BabyMirror\/[^"?]+)"/g, `$1?v=${version}"`);
			res.type("html").send(html);
		});
	}
});
