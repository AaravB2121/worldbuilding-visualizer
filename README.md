# Worldbuilding Visualizer

Keep your story world in one place and see how it fits together: characters, relationships, factions, places, powers, timeline, scenes, and everything you haven't decided yet.

It runs on your own computer, works offline, and saves to a plain file you own. No account and nothing to install.

![Character relationships in the example world](docs/screenshot.png)

## Download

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

## What you can do

- **Connect characters** by dragging from one to another, then click someone to see only their ties.
- **Mark how settled each idea is:** canon, likely, option, unresolved, contradiction or archived. Open questions stay visible instead of getting lost.
- **Separate what the world believes from the hidden truth**, with private notes for yourself.
- **Put places on your own map image.**
- **Order events without exact dates**, and keep alternate versions side by side.
- **Plan scenes** on a board, by act, storyline or status.
- **Compare powers**, from magic to money, by what they allow and what they cost.
- **Save versions**, see what changed since, and go back.

## Your files

Everything is in the **My World** folder next to the program: `world.json` is your world and `history` holds your saved versions. Copy that folder to back it up.

If you start the program from inside the zip, or from a folder it can't write to, the world goes to `Worldbuilding Visualizer/My World` in your home folder instead. The program's window always shows the exact place.

- **Update the app:** replace only the program file and leave *My World* where it is.
- **Keep several worlds:** make a copy of the whole folder for each one.
- **Share a world:** use *Export*, and have the other person choose *New / open*, then *Open a world file*.

The app only answers on your own computer and never contacts the internet.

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
