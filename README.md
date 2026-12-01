# Koya Flower Page

A standalone static page with a rotating ASCII bouquet, sleeping Koya, the existing note, and a three-song player. The page and its assets are all in `public/`. No packages, external fonts, or build step are required.

## Run locally

With Node.js installed, run this from the project folder:

```powershell
node server.mjs
```

Open the loopback URL printed in the terminal. The default port is 8080, or pass another as in `node server.mjs 8081`. Serve the page over HTTP so it can fetch its track list. The local server streams MP3s and serves byte ranges for seeking.

The player starts collapsed and attempts track one, Heaven, as soon as the page loads. If the browser blocks autoplay, use **Tap to open :)** by touch, click, Enter or Space. Desktop playback starts at a reduced audible volume and fades in over 1.5 seconds. iOS playback uses the device volume. The opening sequence always begins with track one. The chevron opens the playlist and seek bar. Manual pause stays in effect when you return to the tab. The operating system may still interrupt playback.

## Change the message or songs

- Edit the paragraph inside `.message` in [public/index.html](public/index.html). Keep the surrounding markup to preserve the safe-area layout.
- Keep exactly three entries in [public/tracks.json](public/tracks.json). Edit each `title`, `artist`, and `audio` path. Put replacement MP3s in `public/assets/audio/` and use paths such as `assets/audio/heaven.mp3`. Optional `cover` points to a local image. Optional `coverSizes` maps square pixel sizes to local art for responsive images and Media Session. Leave both fields out for the blue placeholder. Optional `accent` values can be any CSS color.
- The initial cover is [public/assets/placeholder-cover.png](public/assets/placeholder-cover.png). The source MP3 measurements are in [audio-report.md](audio-report.md).
- [public/rose.js](public/rose.js) contains the bouquet renderer and Koya’s ASCII pose. `PALETTE_NAME` selects the palette. The bouquet’s glow and stars use the existing animation. Audio-reactive effects are off.

## Deploy with GitHub Pages

1. Create an empty GitHub repository, then set it as a remote in this project. GitHub Pages on a free account uses a public repository. Deploying makes the site and audio available to anyone with its URL.
2. Run the following in PowerShell from the project folder, replacing `OWNER` and `REPO`:

   ```powershell
   git remote add origin https://github.com/OWNER/REPO.git
   $pagesCommit = git subtree split --prefix=public
   git push origin "${pagesCommit}:refs/heads/gh-pages"
   ```

3. In the GitHub repository, open **Settings → Pages**. Set **Source** to **Deploy from a branch**, select `gh-pages` and `/(root)`, and save. GitHub shows the site URL after publishing. Repeat the last two commands after committing a change to update the site.
4. Confirm the host serves audio ranges before testing on Safari:

   ```powershell
   curl.exe -sS -D - -o NUL -H "Range: bytes=0-1" https://OWNER.github.io/REPO/assets/audio/heaven.mp3
   ```

   Expect `206 Partial Content`, `Content-Length: 2`, and a `Content-Range` starting with `bytes 0-1/`. Then open the page in Safari, tap Play, and move the seek slider to the middle of each file.

The publishing tree was built locally. The live [MDN audio demo hosted on GitHub Pages](https://mdn.github.io/webaudio-examples/audio-basics/) returned HTTP 206 for its same-origin MP3. The new site has no remote deployment. [GitHub Pages publishing source documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

The page includes `noindex, nofollow` in its robots meta tag and disallows crawling in [public/robots.txt](public/robots.txt). To allow crawling and indexing, remove that meta tag and replace `Disallow: /` with an empty `Disallow:` in the domain’s root robots.txt. A GitHub Pages project path such as `/REPO/` uses the origin’s root robots.txt for crawling rules. The page-level meta tag travels with the page either way. These directives control discovery. Use a host with access control if you need to restrict who can open the link.
