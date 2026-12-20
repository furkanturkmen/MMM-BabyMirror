# MMM-BabyMirror

The baby's name, age, length, weight and photos on your MagicMirror², after the "Baby X" e-ink display.

- **Age counts up by itself:** weeks in the first month, then months until two, then years. It changes at midnight.
- **Phone page** at `http://<mirror>:<port>/MMM-BabyMirror`: name, birth date, place of birth, a caption, and:
  - **Growth:** every measurement with its date (weight, length, head); the mirror shows the latest and the change since the one before.
  - **Development:** milestones with their date.
  - **Day plan:** the same every day (sleep, awake, feeding, bath, night, other); the mirror ticks off what's done, marks what's on now, and counts down to the next feeding and sleep.
  - **Tips:** per week of age, written by you; shown from that week on, until a later week has its own.
  - **Photos:** up to 60, shown in turn (add several at once, remove one, move one earlier, choose how often they change).
  No restart needed.
- **Works with MMM-Studio:** it hands everything over as the `baby` shape. MMM-Studio's tiles for it are listed together under "Baby Mirror": Baby (name, age, length, weight), Baby photo, Baby growth, Baby development, Baby day plan, Baby next and Baby tips. Place each wherever you like. The **Nursery** look in MMM-Studio matches them.
- **On its own** (without MMM-Studio) it draws the stats in any position.

The details and the photos are saved in MagicMirror's `config/` folder (`baby-mirror.json`, `baby-mirror/`), never in this repo or in `config.js`.

## Install

```sh
cd ~/MagicMirror/modules
git clone https://github.com/<you>/MMM-BabyMirror
```

No dependencies.

## Config

```js
{
	module: "MMM-BabyMirror",
	position: "top_center",      // any position; with MMM-Studio, place it in a tile instead
	config: {
		locale: "en-GB",         // how the birth date is written
		settingsPin: ""          // ask for this PIN before the phone page saves
	}
}
```

Then open `/MMM-BabyMirror` on your phone (same network as the mirror) and fill it in.
