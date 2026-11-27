# Konsal: Astro theme with Strapi CMS

Konsal is a website theme for consulting firms, financial advisors and professional services. It is built with [Astro](https://astro.build), and Blogs and Services are managed in [Strapi](https://strapi.io).

**Live demo:** https://konsal-astro-theme.vercel.app

## Pages

| Route | Page |
| --- | --- |
| `/` | Home V1 |
| `/home-v2` | Home V2 |
| `/about` | About |
| `/service` | Service list |
| `/services/[slug]` | Service details (from Strapi) |
| `/blog` | Blog list with featured post |
| `/blogs/[slug]` | Blog details with related posts (from Strapi) |
| `/contact-v1`, `/contact-v2` | Contact pages |
| `/style-guide`, `/license`, `/changelog` | Utility pages |
| `/401`, `/404` | Error pages |

## Requirements

- Node.js 22 or newer
- Optional: a Strapi instance for live content. The ready-made Strapi project lives in [`strapi/`](strapi/README.md). Without it, the theme builds from the bundled demo content.

## Getting started

```bash
npm install
npm run dev            # http://localhost:4321, using the bundled demo content
```

To use Strapi for content:

```bash
cd strapi && npm install && cp .env.example .env   # set fresh secrets in .env
npm run develop                                     # http://localhost:1337/admin
# create an Admin token, then load the demo content:
STRAPI_ADMIN_TOKEN=<token> npm run seed
cd .. && cp .env.example .env                       # set STRAPI_URL=http://localhost:1337
npm run dev
```

| Command | Action |
| --- | --- |
| `npm run dev` | Start the dev server. With `STRAPI_URL` set, Strapi content is fetched on every page load. |
| `npm run build` | Build the static site into `dist/`. With `STRAPI_URL` set, Strapi must be reachable. |
| `npm run preview` | Preview the production build. |
| `npm run check` | Type-check components and pages (`astro check`). |
| `npm run export:demo` | Refresh the bundled demo content from Strapi (see below). |

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `STRAPI_URL` | no | Base URL of Strapi, e.g. `http://localhost:1337`. Leave empty to use the bundled demo content. |
| `STRAPI_API_TOKEN` | no | Read-only Content API token. Only needed if the Public role cannot read Blogs and Services. |
| `SITE_URL` | for production | Public URL of the site, used for canonical links and the sitemap. |

Variables are declared in `astro.config.mjs` (`env.schema`) and read with `astro:env/server`. The token is a server-only secret, so it never reaches the browser.

## Project structure

```
src/
├── components/
│   ├── cards/        BlogCard, ServiceCard (one item of a CMS list)
│   ├── cms/          StrapiImage, BlocksRenderer (rich text), EmptyState
│   ├── layout/       Navbar, Footer (driven by config/menu.json)
│   ├── sections/     One component per page section
│   └── seo/          SeoMeta (title, description, Open Graph, canonical)
├── config/
│   ├── config.json   Site name, SEO defaults, logos, social links, footer credits
│   └── menu.json     Header, dropdown and footer navigation
├── layouts/
│   └── BaseLayout.astro
├── lib/
│   ├── links.ts      Current-page detection for navigation
│   └── strapi.ts     Strapi client, types, media and date helpers
├── data/
│   └── demo-content.json  Demo Blogs and Services (an export of the Strapi project)
├── pages/            File-based routes (see table above)
└── styles/           The template stylesheets (normalize, webflow, konsal)
public/
├── images/           All theme images
├── uploads/          Demo content images (exported from Strapi)
└── js/interactions.js Interactions runtime (animations, menu, slider, lightbox, forms)
```

### Common edits

- **Navigation:** edit `src/config/menu.json`. The current page is highlighted automatically.
- **Site name, SEO defaults, social links:** edit `src/config/config.json`.
- **Page copy:** edit the matching file in `src/components/sections/`.
- **Blog posts and services:** edit them in Strapi.

## How the CMS is wired

| Section | Component | Query |
| --- | --- | --- |
| Home V1 services | `ServiceSection` | 4 newest services |
| Home V2 services | `ServiceBSection` | 4 newest services |
| Service page | `MainServiceSection` | 4 newest services |
| Service details | `ServiceDetailsSection` | one service by slug |
| Home V1 and About blog | `BlogSection`, `BlogSectionAbout` | 3 newest posts |
| Home V2 blog | `BlogBSection` | 3 newest posts |
| Blog page | `BlogMainSection` | featured post, then all other posts |
| Blog details | `BlogDetailsSection` | one post by slug |
| Related posts | `RelatedBlogSection` | 3 newest posts, excluding the current one |

"Newest" means Strapi `createdAt` descending. Only published entries are returned. Rich text uses Strapi's Blocks field. `BlocksRenderer` renders it as plain HTML inside the template's `.w-richtext` containers, so it picks up the template's typography. Images come from the Strapi Media Library, and `srcset` is built from the responsive formats Strapi generates.

If `STRAPI_URL` is set but Strapi cannot be reached, the build fails with a message that names the URL. That stops an empty site from being deployed by accident.

### Demo content

When `STRAPI_URL` is not set, the same components render `src/data/demo-content.json` and the images in `public/uploads/`. These are an export of the Strapi project's published entries, in the same shape as the Strapi REST API, so the theme builds anywhere without a CMS server. To refresh them after editing content in Strapi, run:

```bash
STRAPI_URL=http://localhost:1337 npm run export:demo
```

### Publishing content changes

The site is static, so content changes need a rebuild. In Strapi, open **Settings > Webhooks** and add your host's build hook URL (Netlify, Vercel, Cloudflare Pages and others provide one) for `entry.publish`, `entry.unpublish` and `entry.delete` events.

## Deployment

The site builds to static files, so it can be hosted anywhere (Vercel, Netlify, Cloudflare Pages and others).

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment:** set `SITE_URL` to your domain. Set `STRAPI_URL` (and `STRAPI_API_TOKEN` if needed) to a Strapi instance your host can reach; leave it unset to deploy the demo content.

The Strapi project in `strapi/` is deployed separately, for example on Strapi Cloud, Render or a VPS. See [`strapi/README.md`](strapi/README.md).

## Interactions

Animations, the mobile menu, the Pages dropdown, the testimonial slider, the video lightbox and form states are run by the template's original `public/js/interactions.js`. The script targets elements by their `data-w-id` attributes and the page id on `<html data-wf-page>`, so leave those attributes in place when editing markup. Each page passes its id to `BaseLayout` as `wfPage`.

### Forms

The contact forms keep the template's markup and validation. To receive submissions, set the form's `action` to your form service, such as Formspree, Netlify Forms or your own endpoint.

The `/401` page shows the template's password-page design. Its form posts to the template's original password endpoint (`/.wf_auth`), which only exists on Webflow hosting. Protect pages through your host instead, for example with Netlify or Vercel password protection.
