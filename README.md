# Worldbuilding Visualizer

**See your whole story world at a glance, and never lose track of what you haven't decided yet.**

Worldbuilding Visualizer is a free app for novelists, game masters, game writers, and anyone else inventing a world. You add your characters, places, factions, powers and events, and it shows them as relationship graphs, maps, timelines and scene boards that you can edit and rearrange.

**Runs on your computer. No AI. No account. No subscription.** Your world stays in a plain file that you own.

[**Download it**](#download) or [see what it does](#what-it-does)

![A relationship graph of seven characters, with labeled lines such as "still looking for him" and "rang the bell early"](docs/screenshot.png)

*The relationship graph in Saltmere, the example world that comes with the app. Solid lines are settled. Dashed and dotted ones are ideas the author is still weighing.*

## Why use it

Story worlds usually end up spread across documents, notebooks and chat messages. That works until you need to know who already knows the secret, which ending you settled on, or what else breaks if you change it.

A document shows you one page at a time. This app shows you how the pieces connect, and it treats "I haven't decided" as a normal part of the work:

- **See the connections.** Click a character and everything unrelated to them fades away.
- **Keep your doubts visible.** Every idea can be marked as canon, likely, an option, unresolved or a contradiction, so a guess never passes for a fact.
- **Track who knows what.** What the world believes, what is really true, and your private notes each have their own place.
- **Change your mind safely.** Save a version before a big change, see exactly what is different, and go back if you want to.

## What it does

| | |
| --- | --- |
| ![Three cards, each asking an undecided question about the story](docs/open-questions.png) | ![Events in order, each marked canon](docs/timeline.png) |
| **Open questions** collect what you still have to decide, including contradictions you've spotted. | **The timeline** puts events in order without needing exact dates, and holds alternate versions of the same moment. |
| ![Scene cards in columns for Act I, Act II and Act III](docs/scenes.png) | ![A table of powers with their source, cost, limitation and counter](docs/powers.png) |
| **The scene board** shows each scene's goal and conflict, grouped by act, storyline or status. | **The power table** compares magic, technology and influence by what each allows, what it costs and what stops it. |

There are also character cards, factions, locations, species, religions, cosmology, items and themes, a map that can sit on your own image, a page for drafting prose, a place to record your sources, and a search across all of it.

## Private by design

Version 1 runs entirely on your own computer. It works offline, never contacts the internet, and contains no AI: nothing reads your story, suggests changes to it or writes any of it for you. Every word in your world is one you put there.

## Download

Free for Windows, Mac and Linux. There is nothing to install.

| Your computer | Download |
| --- | --- |
| **Windows** | [worldbuilding-visualizer-windows.zip](https://github.com/AaravB2121/worldbuilding-visualizer/releases/latest/download/worldbuilding-visualizer-windows.zip) |
| **Mac** (M-series chip) | [worldbuilding-visualizer-mac-apple-silicon.zip](https://github.com/AaravB2121/worldbuilding-visualizer/releases/latest/download/worldbuilding-visualizer-mac-apple-silicon.zip) |
| **Mac** (Intel chip) | [worldbuilding-visualizer-mac-intel.zip](https://github.com/AaravB2121/worldbuilding-visualizer/releases/latest/download/worldbuilding-visualizer-mac-intel.zip) |
| **Linux** | [worldbuilding-visualizer-linux.zip](https://github.com/AaravB2121/worldbuilding-visualizer/releases/latest/download/worldbuilding-visualizer-linux.zip) |

1. Extract the zip.
2. Double-click **Worldbuilding Visualizer**. Your browser opens with the app.
3. Start a blank world, or explore the example first.

Keep the small window that appears open while you work, and close it when you're done.

**The first launch asks for confirmation**, because the app isn't signed with a paid certificate:

- **Windows:** click *More info*, then *Run anyway*.
- **Mac:** open *System Settings > Privacy & Security*, scroll down, and click *Open Anyway*.

**Just want to try it?** Download [worldbuilding-visualizer.html](https://github.com/AaravB2121/worldbuilding-visualizer/releases/latest/download/worldbuilding-visualizer.html) and open it in your browser. It's the same app in one file, with no confirmation step. It saves inside that browser, so clearing the browser's data deletes your world. Use **Export** to keep a copy.

## Your files

Everything is in the **My World** folder next to the program: `world.json` is your world and `history` holds your saved versions. Copy that folder to back it up.

If you start the program from inside the zip, or from a folder it can't write to, the world goes to `Worldbuilding Visualizer/My World` in your home folder instead. The program's window always shows the exact place.

- **Update the app:** replace only the program file and leave *My World* where it is.
- **Keep several worlds:** make a copy of the whole folder for each one.
- **Share a world:** use *Export*, and have the other person choose *New / open*, then *Open a world file*.

## Build it yourself

You need Node.js 22+, Go 1.22+ and `zip`. This builds and tests everything and puts the downloads in `release/`:

```bash
./build.sh
```

To work on the interface with live reload, run these in two terminals:

```bash
cd server && mkdir -p ui && touch ui/index.html && go run . -no-open -data ../dev-world
cd web && npm install && npm run dev
```

`web/` is the interface (React and TypeScript, built into a single HTML file). `server/` is a small Go program that contains that file, opens your browser and saves your world. The file format is described in [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## License

[MIT](LICENSE). The bundled libraries and fonts are listed in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt). The example world, Saltmere, is free to reuse too.
