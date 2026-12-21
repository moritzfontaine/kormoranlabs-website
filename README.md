# kormoranlabs-website

The one-page site for [kormoranlabs.com](https://www.kormoranlabs.com): Kormoran Labs and its two
products, [Minute Studio](https://minute-studio.com) and Reverun.

Plain static files, no build step. `index.html` is the page, `assets/site.css` the styles of every page,
`reverun/privacy/` and `reverun/support/` the Reverun privacy policy and support page (the URLs for the App Store and Google Play), `reverun/beta/` the beta page (the public TestFlight link, `https://testflight.apple.com/join/Brxy7r1W`, and how to join and give feedback), `reverun/add/` the page a shared playbook's link opens (see below), `legal/` the legal notice (mentions légales; linked from every footer). `blog/` the blog: `blog/index.html` lists the posts, each post is a folder with an `index.html`, `blog/feed.xml` is the Atom feed. GitHub Pages serves
the repository root (`CNAME`).

- `reverun/add/` and `.well-known/apple-app-site-association`: a playbook shared from Reverun is a link to
  `https://www.kormoranlabs.com/reverun/add/#<playbook>`, the playbook packed after the `#` (JSON, raw DEFLATE,
  base64url; the format is `src/domain/sharing.ts` in the app's repository). Browsers never send what follows the `#`,
  so the playbook never reaches this site. With Reverun installed, iOS hands the link to the app (the association file
  names the paths); otherwise the page reads the playbook in the browser, lists its steps and offers "Open in Reverun"
  (`reverun://add#…`) and the beta. `.nojekyll` lets GitHub Pages serve `.well-known/`, which Jekyll would leave out.
  Android needs `.well-known/assetlinks.json` with the app's signing certificate (SHA-256) once there is an Android build.
- `reverun/playbooks/`: the catalogue of playbooks to start from, with filters by topic and by how often (kept in
  the address, `?topic=work&often=daily`). Each card links to `reverun/add/#<playbook>`; three marked `featured` also
  show in the Reverun section of the home page. The cards are written from `reverun/playbooks/catalog.json` by
  `node tools/playbooks.mjs` (plain Node, no packages), which rewrites only the regions between
  `<!-- generated: … -->` and `<!-- /generated: … -->` in both pages; `--check` says whether they are current.
  To add a playbook: in Reverun, Share playbook, copy the link (or the `href` of the embed code) into a new entry
  with a `topic`, a one-line `blurb` and `"link"`, and run the tool. A `"playbook"` written out in the share format
  (`src/domain/sharing.ts` in the app) is packed by the tool instead. Icons come from the app: when an entry uses a
  new one, run `node tools/playbooks.mjs --icons ../playbooks/src/design/playbookIcons.ts` (writes
  `reverun/playbooks/icons.json`, Phosphor Icons, MIT).
- `reverun/icloud-test/`: a temporary, unlisted test page (can a browser use Reverun's iCloud data?). Remove it once answered.
- `favicon.svg`, `favicon.ico`, `apple-touch-icon-180.png`: tab and home-screen icons.
- `assets/brand/`: the logo pack v1 (marks, lockups, colours and rules in `README.txt`).
- `assets/minute-studio.png`, `assets/reverun.png`: the products' app icons.
- `assets/og.png`: the link preview image.
- `assets/fonts/`: the three typefaces, self-hosted.
- `assets/screens/`: product screens (WebP, 2x phone size), captured from the Minute Studio and Reverun builds.

Type and colour follow the logo pack: Syne Bold for KORMORAN, Cormorant Garamond for text,
JetBrains Mono for labels, served from `assets/fonts/` (Latin subset, SIL OFL) so no visitor data goes to Google; Abyss ground, Moonbone text, the emerald eye as the only
accent. The page follows the system's light or dark setting. Preview it by opening `index.html`
or with `python3 -m http.server`.

## Writing a blog post

1. Copy `blog/you-are-not-a-goldfish/` to `blog/<short-slug>/` and edit its `index.html`: title,
   description, canonical and `og:` URLs, the date (both the `datetime` attribute and the text), the
   summary and the text. Replace or delete the copied images (`*.webp`, and `og.jpg`, the 1200 x 630
   link preview).
2. Add the post at the top of the list in `blog/index.html`.
3. Add an `<entry>` at the top of `blog/feed.xml` and set the feed's `<updated>` to the new date.
