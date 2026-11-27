#!/usr/bin/env node
/**
 * Seeds the Blog and Service collections with the Konsal demo content.
 *
 *   STRAPI_ADMIN_TOKEN=<admin token> npm run seed
 *
 * - Images in data/uploads are uploaded to the Media Library through the
 *   admin upload route (the Strapi MCP server cannot upload files).
 * - Entries are created and published through the Strapi MCP server
 *   (POST /mcp, Streamable HTTP, Admin token auth), using the generated
 *   `create_<type>`, `publish_<type>` and `list_<type>` tools.
 *
 * Safe to run more than once: entries whose slug already exists and files
 * already in the Media Library are skipped.
 *
 * Create the Admin token in Settings > Administration Panel > Admin Tokens
 * with Content Manager access to Blog and Service and Media Library access.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STRAPI_URL = (process.env.STRAPI_URL || 'http://localhost:1337').replace(/\/+$/, '');
const TOKEN = process.env.STRAPI_ADMIN_TOKEN;

if (!TOKEN) {
  console.error('Set STRAPI_ADMIN_TOKEN to an Admin token (Settings > Administration Panel > Admin Tokens).');
  process.exit(1);
}

/* ------------------------------------------------------------------------ */
/*  CSV (RFC 4180) and Webflow rich text -> Strapi blocks                    */
/* ------------------------------------------------------------------------ */

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...data] = rows.filter((r) => r.some(Boolean));
  return data.map((r) => Object.fromEntries(header.map((key, i) => [key, r[i] ?? ''])));
}

const decode = (s) =>
  s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

/** Inline HTML (text, <strong>, <em>, <a>) -> blocks inline nodes. */
function inline(html) {
  const nodes = [];
  const marks = { bold: false, italic: false };
  let link = null;
  for (const part of html.split(/(<[^>]+>)/)) {
    if (!part) continue;
    const tag = part.match(/^<(\/?)(\w+)([^>]*)>$/);
    if (tag) {
      const [, close, name, attrs] = tag;
      const n = name.toLowerCase();
      if (n === 'strong' || n === 'b') marks.bold = !close;
      else if (n === 'em' || n === 'i') marks.italic = !close;
      else if (n === 'a') {
        if (close) { if (link) nodes.push(link); link = null; }
        else link = { type: 'link', url: decode(attrs.match(/href="([^"]*)"/)?.[1] ?? '#'), children: [] };
      }
      continue;
    }
    const text = { type: 'text', text: decode(part) };
    if (marks.bold) text.bold = true;
    if (marks.italic) text.italic = true;
    (link ? link.children : nodes).push(text);
  }
  return nodes.length ? nodes : [{ type: 'text', text: '' }];
}

/** Webflow rich text (h1-h6, p, ol/ul > li, blockquote) -> Strapi blocks. */
function htmlToBlocks(html) {
  const blocks = [];
  const re = /<(h[1-6]|p|ol|ul|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  for (const [, tag, body] of html.matchAll(re)) {
    const t = tag.toLowerCase();
    if (t[0] === 'h') blocks.push({ type: 'heading', level: Number(t[1]), children: inline(body) });
    else if (t === 'p') blocks.push({ type: 'paragraph', children: inline(body) });
    else if (t === 'blockquote') blocks.push({ type: 'quote', children: inline(body) });
    else
      blocks.push({
        type: 'list',
        format: t === 'ol' ? 'ordered' : 'unordered',
        children: [...body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(([, li]) => ({ type: 'list-item', children: inline(li) })),
      });
  }
  return blocks;
}

/** Webflow CDN url -> file name saved in data/uploads. */
const uploadName = (url) => decodeURIComponent(url.split('/').pop()).replace(/^[0-9a-f]{24}_/, '').replace(/ /g, '-');

const toDate = (value) => (value ? new Date(value).toISOString().slice(0, 10) : undefined);

/* ------------------------------------------------------------------------ */
/*  Strapi MCP client (stateless Streamable HTTP)                            */
/* ------------------------------------------------------------------------ */

let rpcId = 0;
async function mcp(name, args) {
  const response = await fetch(`${STRAPI_URL}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: { name, arguments: args } }),
    signal: AbortSignal.timeout(60_000),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`MCP ${name} failed: ${response.status} ${raw.slice(0, 300)}`);
  // Streamable HTTP replies as SSE. Split on "\n" only: content may hold U+2028,
  // which a /m regex would also treat as a line break.
  const data = raw.split('\n').filter((line) => line.startsWith('data: ')).map((line) => line.slice(6));
  const payload = JSON.parse(data.length ? data.join('\n') : raw);
  if (payload.error) throw new Error(`MCP ${name} failed: ${payload.error.message}`);
  const result = payload.result;
  if (result.isError) throw new Error(`MCP ${name} failed: ${result.content?.map((c) => c.text).join(' ')}`);
  return result.structuredContent ?? JSON.parse(result.content.find((c) => c.type === 'text').text);
}

/* ------------------------------------------------------------------------ */
/*  Media                                                                    */
/* ------------------------------------------------------------------------ */

const mediaIds = new Map();

async function loadExistingMedia() {
  let page = 1;
  for (;;) {
    const res = await mcp('media_list_assets', { page, pageSize: 100 });
    const assets = res.results ?? res.data ?? [];
    for (const asset of assets) mediaIds.set(asset.name, asset.id);
    const pageCount = res.pagination?.pageCount ?? 1;
    if (page >= pageCount || assets.length === 0) break;
    page++;
  }
}

async function media(file, alternativeText) {
  if (mediaIds.has(file)) return mediaIds.get(file);
  const ext = path.extname(file).slice(1);
  const type = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
  const form = new FormData();
  form.append('files', new Blob([await readFile(path.join(ROOT, 'data/uploads', file))], { type }), file);
  form.append('fileInfo', JSON.stringify({ name: file, alternativeText }));
  const response = await fetch(`${STRAPI_URL}/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Upload of ${file} failed: ${response.status} ${await response.text()}`);
  const [uploaded] = await response.json();
  mediaIds.set(file, uploaded.id);
  console.log(`  uploaded ${file}`);
  return uploaded.id;
}

/* ------------------------------------------------------------------------ */
/*  Entries                                                                  */
/* ------------------------------------------------------------------------ */

/** slug -> documentId for every entry of a type with the given status. */
async function entriesByStatus(type, status) {
  const res = await mcp(`list_${type}`, { status, pageSize: 100 });
  return new Map((res.results ?? res.data ?? []).map((entry) => [entry.slug, entry.documentId]));
}

async function seed(type, rows, toData) {
  const published = await entriesByStatus(type, 'published');
  const drafts = await entriesByStatus(type, 'draft');
  // Oldest first, so `createdAt:desc` on the site reproduces the original order.
  const ordered = rows
    .filter((row) => row.Archived !== 'true' && row.Draft !== 'true')
    .sort((a, b) => new Date(a['Created On']) - new Date(b['Created On']));

  for (const row of ordered) {
    if (published.has(row.Slug)) {
      console.log(`  skip ${type} "${row.Slug}" (already published)`);
      continue;
    }
    if (drafts.has(row.Slug)) {
      await mcp(`publish_${type}`, { documentId: drafts.get(row.Slug) });
      console.log(`  published existing draft ${type} "${row.Slug}"`);
      continue;
    }
    const data = await toData(row);
    const created = await mcp(`create_${type}`, { data });
    const documentId = created.documentId ?? created.data?.documentId;
    await mcp(`publish_${type}`, { documentId });
    console.log(`  created and published ${type} "${row.Slug}"`);
  }
}

await loadExistingMedia();

console.log('Services');
const services = parseCsv(await readFile(path.join(ROOT, 'data/services.csv'), 'utf8'));
await seed('service', services, async (row) => ({
  title: row['Service Header'],
  slug: row.Slug,
  summary: row['Service Summery Text'],
  icon: row['Service Icon'] ? await media(uploadName(row['Service Icon']), '') : undefined,
  image: row['Service Image'] ? await media(uploadName(row['Service Image']), '') : undefined,
  content: htmlToBlocks(row['Service Rich Text']),
}));

console.log('Blogs');
const blogs = parseCsv(await readFile(path.join(ROOT, 'data/blogs.csv'), 'utf8'));
await seed('blog', blogs, async (row) => ({
  title: row['Blog Header'],
  slug: row.Slug,
  summary: row['Blog Summery Text'] || undefined,
  image: row['Blog Image'] ? await media(uploadName(row['Blog Image']), row['Blog Header']) : undefined,
  authorName: row['Author Name'],
  readingTime: row['Reading Time'],
  publishedDate: toDate(row['Published On']),
  isFeatured: row['Is Featured'] === 'true',
  content: htmlToBlocks(row['Blog Rich Text']),
}));

console.log('Done.');
