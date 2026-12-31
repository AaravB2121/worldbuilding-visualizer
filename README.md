# Worldbuilding Visualizer

**See your whole story world at a glance, and never lose track of what you haven't decided yet.**

Worldbuilding Visualizer is a free app for novelists, game masters, game writers, and anyone else inventing a world. You add your characters, places, factions, powers and events, and it shows them as relationship graphs, maps, timelines and scene boards that you can edit and rearrange.

**Runs on your computer. No account. No subscription. AI only if you want it, and never to write for you.** Your world stays in a plain file that you own.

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

There are also character cards, factions, locations, species, religions, cosmology, items and themes, a map that can sit on your own image, a page for drafting prose, a place to keep your sources (add `.txt`, `.md`, `.docx` or `.odt` files), and a search across all of it.

## Private by design

The app runs on your own computer and works offline. Version 1.0 contained no AI at all. Newer versions can connect to one, but it is off until you turn it on, and while it is off the app contacts nothing on the internet and nothing reads your story.

## AI is optional

**You never need it.** Every tab and view works without AI, and you can hide its button completely.

If you already have pages of notes, though, typing them all in again is slow. You can connect Claude or another AI to do the filing: it reads what you wrote and fills in the characters, relationships, timeline and other tabs from it.

![The AI helper beside the relationship graph, showing its progress and asking which of two conflicting ages is right](docs/ai-helper.png)

**It files. It doesn't write.**

- It has no way to change your Writing tab, your sources or your private notes.
- It is told to record only what your text says, and to ask you instead of filling gaps with ideas of its own.
- It must quote your words for every change. If the app can't find that quote in your text, the change waits for your yes.
- When something contradicts itself or is unclear, it asks you.
- The app saves a version before each update. **Put everything back** undoes the whole update, and *Version History* keeps every version.

An AI can still misread you, so look over what it changed. Tick **Ask me before every change** to approve each edit yourself.

### How to use it

1. Add your files on the **Sources** tab, or write in the **Writing** tab.
2. Click the small robot on the right edge of the screen and choose a connection.
3. Watch the tabs fill in, and answer its questions in the same panel.

Later, add another source, or describe a change in the Writing tab, such as "Mara is Tobin's aunt now, not his sister". The AI reads only what is new and updates every tab it affects.

| Connection | What you need | Cost |
| --- | --- | --- |
| **Claude or another AI app** | The Claude app on Windows or Mac, with the extension that the robot panel gives you. Claude Code and other apps that accept a local MCP server work too. | Uses your existing account and its limits |
| **Copy and paste** | Any AI chat, in any browser. The app writes the request and you paste the reply back. | Works with free accounts |
| **API key, or an AI on your computer** | A key from Anthropic, OpenAI, Google or a similar service, or Ollama or LM Studio running on your computer. | A key is billed by its provider. An AI on your computer is free. |

The single HTML file supports copy and paste only.

### What the AI sees

When you start a reading, the AI you chose receives the new parts of the texts you ticked, the entries they mention (including their hidden truths), and the names and timeline of the rest of your world. Your private notes are never sent. This app doesn't collect anything or train on anything, and there is no server of ours in between.

What happens next depends on the AI company, and often on a setting in your account.

<details>
<summary><b>How to make sure your writing isn't used to train AI</b></summary>

<br>

Check this **before** you connect. Turning a setting off generally doesn't undo training that has already happened. These were checked in December 2026, and companies change their terms, so follow the links for the current version.

| What you use | Used for training? | What to do |
| --- | --- | --- |
| **An AI on your own computer**, such as Ollama or LM Studio | No. A model running on your computer keeps your text there. | Pick a model you downloaded, not a cloud model. |
| **Claude** (Free, Pro, Max) | Only if the setting is on | Open [Settings > Privacy](https://claude.ai/settings/data-privacy-controls) and turn off *Help Improve our AI models*. [Details](https://privacy.claude.com/en/articles/12109829-how-do-i-change-my-model-improvement-privacy-settings) |
| **Claude API key**, or Claude for Work | Not by default | Nothing, unless you opted in. Don't send feedback on replies. [Details](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training) |
| **ChatGPT** (personal accounts) | It may be, unless you opt out | Open *Settings > Data controls* and turn off *Improve the model for everyone*. [Details](https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt) |
| **OpenAI API key** | Not by default | Nothing, unless you opted in. [Details](https://help.openai.com/en/articles/5722486-how-your-data-is-used-to-improve-model-performance) |
| **Gemini app** | It may be, while history is on | Turn off history on the [Gemini activity page](https://myactivity.google.com/product/gemini). People review some chats. [Details](https://support.google.com/gemini/answer/13594961?hl=en) |
| **Gemini API key** | Free use: yes, and people may read it. Paid use: no. | Use a paid key. In the EEA, the UK and Switzerland the paid terms apply to free use too. [Details](https://ai.google.dev/gemini-api/terms) |

Good to know:

- **Feedback buttons count.** Rating a reply can send that conversation to the company even when training is off.
- **Safety checks are separate.** Companies may still keep or review conversations flagged for breaking their rules.
- **Not on this list?** Search the service's help pages for "training" before you paste your story into it.

If you want no doubt at all, use an AI on your own computer, or leave AI off.

</details>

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

**Just want to try it?** Download [worldbuilding-visualizer.html](https://github.com/AaravB2121/worldbuilding-visualizer/releases/latest/download/worldbuilding-visualizer.html) and open it in your browser. It's the same app in one file, with no confirmation step. AI works there by copy and paste only. It saves inside that browser, so clearing the browser's data deletes your world. Use **Export** to keep a copy.

## Your files

Everything is in the **My World** folder next to the program: `world.json` is your world and `history` holds your saved versions. Copy that folder to back it up.

If you start the program from inside the zip, or from a folder it can't write to, the world goes to `Worldbuilding Visualizer/My World` in your home folder instead. The program's window always shows the exact place.

- **Update the app:** replace only the program file and leave *My World* where it is.
- **Keep several worlds:** make a copy of the whole folder for each one.
- **Share a world:** use *Export*, and have the other person choose *New / open*, then *Open a world file*.

## Build it yourself

You need Node.js 22+, Go 1.25+ and `zip`. This builds and tests everything and puts the downloads in `release/`:

```bash
./build.sh
```

To work on the interface with live reload, run these in two terminals:

```bash
cd server && mkdir -p ui && touch ui/index.html ui/claude-extension.mcpb && go run . -no-open -data ../dev-world
cd web && npm install && npm run dev
```

`web/` is the interface (React and TypeScript, built into a single HTML file). `server/` is a small Go program that contains that file, opens your browser and saves your world; it also passes messages to an AI if you connect one. `claude-extension/` connects the Claude app. The file format is described in [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## License

[MIT](LICENSE). The bundled libraries and fonts are listed in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt). The example world, Saltmere, is free to reuse too.
