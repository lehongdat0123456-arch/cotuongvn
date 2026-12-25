# GitHub Pages deployment — Xiangqi Royal Oriental Exec09

This source package is ready for a static GitHub Pages deployment. The game is HTML/CSS/JavaScript ES Modules and has no build-time package dependencies. The workflow packages only the playable site (`index.html`, `assets/`, and `src/`); it does not publish tests, project reports, or workflow source as website content.

## What the repository owner needs to do once

1. Create or select the **repository dedicated to Xiangqi Royal Oriental**. Do not use a different project repository such as the separate asset-system repository.
2. Upload/commit the contents of this package at the repository root. Keep `index.html` at the root.
3. In that repository, open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Push the files to `main` or `master`. The included workflow runs automatically. It can also be started manually from **Actions → Deploy Xiangqi Royal Oriental to GitHub Pages → Run workflow**.
5. After the run succeeds, open **Settings → Pages → Visit site**. GitHub displays the actual public URL there.

The workflow uses GitHub's supported Pages actions (`actions/checkout@v6`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v4`, and `actions/deploy-pages@v4`) and least-privilege permissions (`contents: read`, `pages: write`, `id-token: write`). No Node package installation, npm build, Jekyll build, or local tool installation is required for deployment.

## Important limits

- GitHub Pages requires a repository and appropriate account/repository permissions. A ZIP file by itself cannot be pushed or published without access to the target repository.
- Pages sites are publicly accessible. Do not upload private credentials, personal data, or secrets into the repository.
- This package does not claim that a deployment has happened. The public URL is valid only after the workflow reports success.
- For local testing, use `python3 -m http.server 8000` in the project folder, then open `http://localhost:8000`. The browser must load the project over HTTP/HTTPS because it uses JavaScript modules and fetches `assets/pieces.svg`.
