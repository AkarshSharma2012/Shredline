# Shredline

Your guitar tabs on a 3D guitar that plays every note. Open a tab, press play, and each note lights up on the neck where your fingers go, with bends, slides and hammer-ons, while the band plays behind you.

**[Download for Android](https://akarshsharma2012.github.io/Shredline/)** · [Try it in the browser](https://akarshsharma2012.github.io/Shredline/app/)

## What it does

- **Bring any tab.** Guitar Pro (.gp, .gpx, .gp3 to .gp5), MusicXML and MIDI files, text tabs you paste in, or tab files and pages shared from your browser.
- **The whole band.** Drums, bass and other guitars play along. Switch to just your part, or take your part out and play it yourself. Pick lead, rhythm or bass, and the tone.
- **Practice tools.** Half speed without changing pitch, loops with a speed trainer, fret or finger numbers, and scale shapes on the neck.
- **Learn mode.** The song waits on each note until the microphone hears you play it.
- **Play mode.** Play along with the band and get each note scored on timing. Film yourself too.
- **Videos.** Vertical, square or wide MP4s at 60 fps with custom guitar finishes, stage looks, your own photo as the backdrop, and effects that follow the music.

Everything is free. There are no ads and no account, nothing is collected, and it works offline.

## Built-in songs

New arrangements of public-domain music (Grieg, Leontovych, Rimsky-Korsakov) and three original pieces.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run e2e        # end-to-end tests (Playwright)
npm run build
```

Pushing to `main` builds a signed APK in GitHub Actions and publishes it with the download page and the web version to GitHub Pages.

## Credits

Tab rendering and playback: [alphaTab](https://alphatab.net) (MPL-2.0). Sound: Sonivox SoundFont (Apache-2.0). 3D: [three.js](https://threejs.org) (MIT). Video: [Mediabunny](https://mediabunny.dev) (MPL-2.0). Pitch detection: [pitchy](https://github.com/ianprime0509/pitchy) (MIT). Type: Barlow (OFL).

Shredline is an independent project and is not affiliated with any other guitar or tab app.

## Licence

MIT
