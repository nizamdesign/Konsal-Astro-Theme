# Konsal: Strapi CMS

The Strapi 5 backend for the Konsal Astro theme. It holds two collection types, **Blog** and **Service**, and includes demo content that matches the theme.

## Content model

### Blog (`api::blog.blog`), REST endpoint `/api/blogs`

| Field | Type | Used for |
| --- | --- | --- |
| `title` | Text, required | Card title, page heading |
| `slug` | UID (from title), required | `/blogs/[slug]` |
| `summary` | Long text | Featured post summary, meta description |
| `image` | Media (single image) | Card, featured and detail images |
| `authorName` | Text | "Author" on the detail page |
| `readingTime` | Text, e.g. `04 min` | "Reading Time" on the detail page |
| `publishedDate` | Date | "Published" on the detail page |
| `isFeatured` | Boolean | The featured post on `/blog` |
| `content` | Rich text (Blocks) | Article body |

### Service (`api::service.service`), REST endpoint `/api/services`

| Field | Type | Used for |
| --- | --- | --- |
| `title` | Text, required | Card title, page heading |
| `slug` | UID (from title), required | `/services/[slug]` |
| `summary` | Long text | Card text, meta description |
| `icon` | Media (single image) | Card icon |
| `image` | Media (single image) | Detail page image |
| `content` | Rich text (Blocks) | Service body |

Both types use Draft & Publish, and the site only shows published entries. There are no relations between them: the author is a plain text field, just as in the original template. Schemas live in `src/api/*/content-types/*/schema.json`.

On every start, `src/index.ts` grants the **Public** role `find` and `findOne` on Blog and Service, so the Astro site can read content without a token. It only adds permissions that are missing, so changes you make in the admin panel are kept.

## Getting started

```bash
cp .env.example .env     # generate fresh secrets for production
npm install
npm run develop          # http://localhost:1337/admin
```

Create your administrator account on first launch.

### Load the demo content

1. In the admin panel, open **Settings > Administration Panel > Admin Tokens** and create a token with:
   - Content Manager: create, read, update, delete and publish on **Blog** and **Service**
   - Media Library: read and create (upload)
2. Run:

   ```bash
   STRAPI_ADMIN_TOKEN=<token> npm run seed
   ```

The seed script (`scripts/seed.mjs`) reads the content exports in `data/*.csv` and the images in `data/uploads/`. It then:

- uploads the images to the Media Library through Strapi's upload API, because the MCP server cannot upload files
- creates and publishes every entry through the **Strapi MCP server**, using the `create_blog`, `publish_blog`, `create_service` and `publish_service` tools

It can be re-run safely. Entries that already exist are skipped, and drafts left by an interrupted run are published.

## Strapi MCP server

The MCP server is enabled in `config/server.ts` (`mcp.enabled`; set `MCP_ENABLED=false` to turn it off). It serves Streamable HTTP at `POST /mcp` and authenticates with an Admin token. For each content type it exposes `list_*`, `get_*`, `create_*`, `update_*`, `delete_*`, `publish_*`, `unpublish_*` and `discard_*_draft`, plus Media Library tools. Each token only sees the tools its permissions allow.

Connect an MCP client, for example Claude Code:

```bash
claude mcp add strapi-mcp --transport http http://localhost:1337/mcp -H "Authorization: Bearer <ADMIN_TOKEN>"
```

See the [Strapi MCP server documentation](https://docs.strapi.io/cms/features/strapi-mcp-server) for other clients.

## Uploads

SVG uploads are allowed (`UPLOAD_ALLOW_SVG=true`) because the service icons are SVG files. Only admins can upload, and the site renders icons with `<img>`, which never runs embedded scripts. Set `UPLOAD_ALLOW_SVG=false` to block SVG again.

## Production

- Use PostgreSQL or MySQL instead of SQLite (see `config/database.ts` and `.env.example`).
- Use a cloud upload provider, such as S3 or Cloudinary, so media survives redeploys.
- Set new values for every secret in `.env`.
- Add a webhook (**Settings > Webhooks**) that triggers a rebuild of the Astro site whenever an entry is published, unpublished or deleted.
