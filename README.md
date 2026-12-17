# CodeStage

A self-hosted studio for making Instagram Reels where C# code types itself in a
VS Code lookalike editor, synced to the lyrics of a song you provide, with
concert-style effects: particle sparks, laser beams on strong beats, light
sweeps, a pulsing glow, and a terminal finale that runs `dotnet run`.

Vanilla HTML, CSS and JavaScript. No build step, no CDNs, works offline on
your LAN. The stage is a 1080x1920 canvas, so the preview and the exported
video match exactly.

## Run it

```sh
cd codestage
node server.mjs
# open http://localhost:8797
```

Set `PORT` to change the port. Or with Docker:

```sh
docker build -t codestage .
docker run --rm -p 8797:8797 codestage
```

## Workflow

1. Drop in an MP3 (or click **Load demo track** to try it with a built-in
   synth beat, demo code, and pre-set markers).
2. Set trim start and end to the section of the song you want.
3. Write your C# code. Keep lines fairly short, around 34 characters, so they
   sit nicely in the portrait frame. The view auto-scrolls and follows the
   cursor sideways when needed.
4. Sync the typing:
   - **Tap-to-sync**: play the song and press Space or M on each lyric word.
     Each tap stamps the next chunk of code.
   - **Auto-distribute**: spread all chunks evenly across the trim range.
   - **Beat grid**: set or tap the BPM, then place markers on beats.
   - Fine-tune any marker in the list, or select it and nudge with the
     arrow keys (0.05 second steps).
5. Pick a theme (Dark+, Monokai, Dracula, One Dark, Solarized Dark), tune
   font size and FX intensity, and set the terminal output lines for the
   finale.
6. **Export video** records the stage plus audio in real time and downloads
   the result.

## Export format notes

Export uses the browser's MediaRecorder. Chrome and Edge usually produce
WebM; some browsers (notably Safari on recent macOS, and Chrome builds with
MP4 recording) produce MP4. CodeStage prefers MP4 when the browser offers
it. Instagram accepts MP4 most reliably, so if you get a WebM and the upload
is rejected, convert it first, for example:

```sh
ffmpeg -i codestage-Program.webm -c:v libx264 -pix_fmt yuv420p -c:a aac reel.mp4
```

Recording happens in real time, so a 30 second trim takes 30 seconds to
export. Keep the tab in front while it records.

## Projects

Settings, code and markers autosave in the browser (localStorage). Export and
import project JSON from the top bar. The audio file is not included in the
project, so re-upload the MP3 after importing.

## Files

- `index.html` page structure and controls
- `styles.css` studio UI styling
- `app.js` audio engine, markers, canvas stage, FX, export
- `server.mjs` tiny static file server (Node, no dependencies)
- `Dockerfile` node:22-alpine image
