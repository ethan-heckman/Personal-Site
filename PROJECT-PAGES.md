# Building project pages for eheckman.com

This is a guide for anyone (person or AI chat) adding a project to Ethan's site, or writing up an existing one. Read it all before you start: the pieces depend on each other.

The site is plain HTML, CSS and JavaScript with no build step, in the repo `ethan-heckman/Personal-Site`. GitHub Pages serves the `main` branch at https://eheckman.com.

## How a project fits together

Every project has four parts:

| Part | Where | What it is |
| --- | --- | --- |
| **Stone** | `index.html`, in the Projects section's `.garden` | A round stone on the home page: name, picture, one-line description. Clicking it opens the project page. |
| **Project page** | `<slug>.html` in the root, e.g. `displaced.html` | A short white page: picture, name, the same one line, a button that opens the project, and room for a write-up. |
| **The project itself** | A file in the repo (`gamenight.html`, `clock.html`, `displaced-globe.html`, `succseat/CU_SuccSeat.html`) or an outside link (Shpruce: https://shpruce.co/) | What the button on the project page opens. |
| **Picture** | `images/projects/` | Used on both the stone and the project page. |

### Current projects

| Project | Slug and page | Stone size | Opens | Picture |
| --- | --- | --- | --- | --- |
| Shpruce | `shpruce` → `shpruce.html` | 5 | https://shpruce.co/ | Inline SVG tree and wordmark |
| Game Night | `game` → `game-night.html` | 5 | `gamenight.html` | `chip-shuffle.webp` (animated), `chip-still.png` |
| Big Clock | `clock` → `big-clock.html` | 3 | `clock.html` | Inline SVG clock face |
| Succseat | `succseat` → `succseat.html` | 3 | `succseat/CU_SuccSeat.html` (download, plus a hosted demo behind a warning dialog) | `succseat-spin.webp` (animated), `succseat-still.png` |
| Displaced | `displaced` → `displaced.html` | 3 | `displaced-globe.html` | `displaced-globe.webp` (smooth, not pixel art) |

The **slug** is the short name used in class names: `.project-<slug>` on the stone and the page's art block, and `.project-<slug>-page` on the page's `<main>`.

## 1. The picture

- **Format:** a square-ish image with a transparent background, about 360px across, saved as `.webp` in `images/projects/`. It's decorative (`alt=""`), because the project's name is right next to it.
- **Pixel art is the default.** Every project picture is drawn with crisp pixel edges (`image-rendering: pixelated`). For a smooth picture, such as a photo or a rendered globe, add one line to `css/style.css`:
  ```css
  .project-<slug> .project-logo img { image-rendering: auto; }
  ```
  It covers both the stone and the project page.
- **Animated pictures** (animated `.webp`) need a still version (`.png`) for people who ask for reduced motion. See the `<picture>` markup below.
- **Inline SVG** also works. Big Clock and Shpruce do this. Mark the wrapper `aria-hidden="true"` and the `<svg>` `focusable="false"`.
- **Capturing from a web project:** open it in a headless browser, screenshot, then cut the subject out onto transparency. For example, flood-fill the background from the corners, which keeps white areas inside the subject. Check the result on both the page colour and a dark background before using it.

## 2. The project page

Copy `displaced.html` and change the marked parts. The skeleton:

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="NAME, ONE LINE IN LOWER CASE, by Ethan.">
    <title>NAME — Ethan</title>
    <link rel="stylesheet" href="css/style.css?v=VERSION">
</head>
<body class="project-page-body">
    <main class="project-page project-SLUG-page" id="main-content">
        <div class="project-page-art project-SLUG">
            <picture class="project-logo">
            <!-- only for an animated picture: a still for people who ask for reduced motion -->
            <source srcset="images/projects/SLUG-still.png" media="(prefers-reduced-motion: reduce)">
            <img src="images/projects/PICTURE.webp" alt="">
            </picture>
        </div>
        <h1>NAME</h1>
        <p class="project-page-lede">THE ONE LINE, WORD FOR WORD AS ON THE STONE.</p>
        <div class="project-actions">
            <a class="action-btn action-primary" href="THE-PROJECT.html">VERB the project</a>
        </div>
        <!-- More about NAME: write about the project here, e.g. why you made it, how it works and what's
             next. Paragraphs (<p>), headings (<h2>) and images go inside this section. -->
        <section class="project-more">
        </section>
        <footer class="site-footer">&copy; <a href="index.html">Ethan</a></footer>
    </main>
</body>
</html>
```

Conventions:
- **Title:** `Name — Ethan`, with an em dash.
- **The one line** is identical on the stone, the page lede and (lower-cased, ending "by Ethan.") the meta description. Keep it under about ten words. Examples: "Tabletop simulator powered by Three.js and Photon." and "50 years of human displacement mapped on a 3D globe."
- **Button:** the primary button names the action in plain words: "Open the globe", "Play Game Night", "Open the clock", "Download Succseat". A second option is a plain `action-btn` (no `action-primary`) beside it. An optional `<p class="project-note">` under the buttons holds one short practical note, such as Succseat's "One HTML file. It runs in the browser…".
- **Write-up:** goes inside `<section class="project-more">` as `<h2>`, `<p>` and images (with real alt text). The section hides itself while empty. Write only what Ethan has said about the project; don't invent results, numbers or users.
- **Look:** the page is white. That's deliberate: clicking a stone on the home page grows a white disc that fills the screen (`js/project-open.js`) before the page loads, so the two meet seamlessly. Headings use the Vividly font and text uses Courier Prime, and the accent colour is the brown `#934d2e`. All of this comes from `css/style.css`, so don't add page-level styles unless a project truly needs them.
- **The project file itself** (for example `displaced-globe.html`) is Ethan's own work. Add it unchanged unless he asks for changes.

## 3. The stone on the home page

### Markup

Add an `<li>` to `<ul class="project-grid">` inside `.garden` in `index.html`. The order of the `<li>`s is the order screen readers and keyboards go through the projects, so place it sensibly. Their position on screen comes from CSS.

```html
<li class="project project-art project-SLUG">
    <h3 class="project-name"><a href="SLUG.html">NAME</a></h3>
    <picture class="project-logo">
        <source srcset="images/projects/SLUG-still.png" media="(prefers-reduced-motion: reduce)"><!-- animated pictures only -->
        <img src="images/projects/PICTURE.webp" alt="">
    </picture>
    <p>THE ONE LINE.</p>
</li>
```

The link in the `<h3>` makes the whole stone clickable, and `js/project-open.js` adds the white-disc opening for every stone automatically.

### Size

The garden is one close, uneven group of stones sized in the ratio **5 : 3 : 2**:
- **Size 5:** big projects (Shpruce, Game Night).
- **Size 3:** smaller projects (Big Clock, Succseat, Displaced).
- **Size 2:** plain grey stones with no project. They're decorative, are hidden from screen readers, and live in the `.stones` div as `<span class="stone stone-N"></span>`.

Ask Ethan which size a new project gets. Size-3 stones are small enough that their one-line description is hidden from view; screen readers still read it. On phones, size-5 stones hide theirs too.

### Position: use the tool

Don't place stones by hand. Run `tools/garden_layout.py`. It:
- keeps every pair of stones apart even when both are enlarged (hover and focus grow a stone 1.08x)
- keeps the stones inside the garden
- centres the group on the garden's centre lines
- lays out both the wide garden (16:9) and the taller phone garden, whose height it picks

Steps:
1. Add a line for the new stone to `STONES` in the tool, with a rough centre for each layout near where it should go, and its size.
2. Run `python3 tools/garden_layout.py`.
3. Paste the two printed blocks over the matching lines in `css/style.css`. Search for `.garden .project-grid > .project-shpruce { --d:`. The wide lines come just before `@media (max-width: 760px) {`, and the phone lines are inside that media query, including its `aspect-ratio` line.
4. Copy the printed positions back into `STONES`, so the tool's starting point matches the site.

## 4. Cache-busting

Browsers cache the CSS and JS, so every link to them carries a version: `css/style.css?v=20261230a`. When you change a file, bump its version wherever it's linked: the date as `YYYYMMDD` plus a letter. New pages should link the same CSS version as `index.html`.

## 5. Check before you commit

Serve the repo locally (`python3 -m http.server`) and look at it in a browser:
- **Sizes:** the home page at a wide window (1440×900), a smaller laptop window (about 1100×720) and a phone (390×844). The new stone should sit inside the group without touching anything, including when hovered.
- **The click:** clicking the stone grows the white disc and lands on the project page.
- **The project page:** the picture, name, line and button show, and the button opens the project.
- **Reduced motion and errors:** with reduced motion on, animated pictures show their still. The console should show no errors.

## 6. Commits and pull requests

- **Branch:** start a new branch from the latest `main` (`git fetch origin` first; Ethan often pushes in between).
- **Commits:** clear messages saying what changed and why.
- **Pull request:** open one against `main` with a short description of the change. **Ethan reviews and merges.** Don't merge unless he asks.
- **Leave the rest alone:** the home page's sliding panels (`js/slides.js`), the drifting dunes (`js/dunes.js`) and the phone layout aren't part of adding a project.
