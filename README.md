# Emilee Chen's portfolio

My portfolio site, hosted by a small robot named Ohmie.

**Visit it at [emchen06.github.io](https://emchen06.github.io)**

[![Hey, I'm Emilee. Ohmie the robot waves from inside a purple photobooth.](preview.png)](https://emchen06.github.io)

## Things to try

- **Take a photo strip.** Pose Ohmie in the photobooth, snap four photos and save the strip.
- **Pick something up off the bench.** Each project opens into its own story.
- **Turn the stereo knob** to go through my top five songs.
- **Strum the guitar**, and flip the sun to dusk.
- **Play volleyball.** Press space to bump and S to spike while the ball is in the air. On a phone, tap to bump and double tap to spike.
- **Pin an idea** for my next project to the breadboard, or react to someone else's.

## How it's made

- **The page** is plain HTML, CSS and JavaScript in one file, with no framework. The drawings are SVG and canvas.
- **The build** is one Python script using only the standard library. It turns my Markdown stories into the page, and shrinks photos and strips their metadata, including location.
- **The idea board** is a Cloudflare Worker with a D1 database. It limits how often people can post and has a private page for moderating.
- **Hosting** is GitHub Pages.

## What's where

| Path | What it is |
|---|---|
| `emilee-chen.html` | The page. Edit this one |
| `index.html` | The built page. Generated, so don't edit it by hand |
| `build.py` | Puts the stories and photos into the page |
| `writing/` | Stories and captions, in Markdown |
| `photos/` | Web-sized photos, made by the build |
| `tests/` | The checks that run before the site goes live |
| `backend/` | The idea board, with its own [setup guide](backend/README.md) |

## Run it locally

You need Python 3. Resizing new photos also needs Windows, because it uses PowerShell.

```
py build.py
py -m http.server 8000
```

Then open <http://localhost:8000>. Ideas sent from there go to the real board.

## Checks

Every push to `main` runs these in GitHub Actions, and the site only updates if they all pass:

- **Private info:** no photo metadata, keys, phone numbers or personal email addresses.
- **Build:** `index.html` matches the latest stories and page, and every file it uses is there.
- **Browser:** the page works in Chrome at desktop and phone sizes, including the photobooth, stereo and volleyball.

A pre-push hook runs the first two on my laptop as well, so private info is caught before it's public. To turn it on, and to run the checks by hand:

```
git config core.hooksPath .githooks
py tests/check.py
node tests/browser.mjs
```

The browser test needs Node 22 or newer, and Chrome.

## Contact

[LinkedIn](https://www.linkedin.com/in/emilee-chen-3b4246249/) · [Devpost](https://devpost.com/EmChen06) · [e265chen@uwaterloo.ca](mailto:e265chen@uwaterloo.ca)
