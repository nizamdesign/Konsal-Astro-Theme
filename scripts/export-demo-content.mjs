#!/usr/bin/env node
/**
 * Exports the published Blogs and Services from Strapi into the theme's
 * bundled demo content, used when STRAPI_URL is not set:
 *   - src/data/demo-content.json  (API responses, same shape the site reads)
 *   - public/uploads/*            (every referenced image and its formats)
 *
 *   STRAPI_URL=http://localhost:1337 npm run export:demo
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STRAPI_URL = (process.env.STRAPI_URL || 'http://localhost:1337').replace(/\/+$/, '');
const headers = process.env.STRAPI_API_TOKEN ? { Authorization: `Bearer ${process.env.STRAPI_API_TOKEN}` } : {};

const collections = {
  blogs: { sort: 'createdAt:desc', 'populate[0]': 'image' },
  services: { sort: 'createdAt:desc', 'populate[0]': 'icon', 'populate[1]': 'image' },
};

const content = {};
const uploads = new Set();
const collectMedia = (media) => {
  if (!media?.url) return;
  uploads.add(media.url);
  for (const format of Object.values(media.formats ?? {})) uploads.add(format.url);
};

for (const [endpoint, params] of Object.entries(collections)) {
  const query = new URLSearchParams({ ...params, 'pagination[pageSize]': '100' });
  const response = await fetch(`${STRAPI_URL}/api/${endpoint}?${query}`, { headers });
  if (!response.ok) throw new Error(`GET /api/${endpoint} failed: ${response.status}`);
  const { data } = await response.json();
  content[endpoint] = data;
  for (const entry of data) [entry.image, entry.icon].forEach(collectMedia);
  console.log(`${endpoint}: ${data.length} entries`);
}

await mkdir(path.join(ROOT, 'src/data'), { recursive: true });
await writeFile(path.join(ROOT, 'src/data/demo-content.json'), JSON.stringify(content, null, 2) + '\n');

for (const url of uploads) {
  if (!url.startsWith('/uploads/')) continue; // cloud provider URLs are already absolute
  const response = await fetch(`${STRAPI_URL}${url}`);
  if (!response.ok) throw new Error(`GET ${url} failed: ${response.status}`);
  const file = path.join(ROOT, 'public', url);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
}
console.log(`media: ${uploads.size} files`);
