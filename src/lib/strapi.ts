import { STRAPI_API_TOKEN, STRAPI_URL } from 'astro:env/server';
import demoContent from '../data/demo-content.json';

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface StrapiMediaFormat {
  url: string;
  width: number;
  height: number;
}

export interface StrapiMedia {
  url: string;
  alternativeText: string | null;
  width: number | null;
  height: number | null;
  formats: Record<string, StrapiMediaFormat> | null;
}

export interface BlocksTextNode {
  type: 'text';
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
}

export interface BlocksLinkNode {
  type: 'link';
  url: string;
  children: BlocksTextNode[];
}

export type BlocksInlineNode = BlocksTextNode | BlocksLinkNode;

export interface BlocksNode {
  type: 'paragraph' | 'heading' | 'list' | 'list-item' | 'quote' | 'code' | 'image';
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  format?: 'ordered' | 'unordered';
  image?: StrapiMedia;
  children?: (BlocksNode | BlocksInlineNode)[];
}

interface StrapiDocument {
  id: number;
  documentId: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface Blog extends StrapiDocument {
  title: string;
  slug: string;
  summary: string | null;
  image: StrapiMedia | null;
  authorName: string | null;
  readingTime: string | null;
  publishedDate: string | null;
  isFeatured: boolean | null;
  content: BlocksNode[] | null;
}

export interface Service extends StrapiDocument {
  title: string;
  slug: string;
  summary: string | null;
  icon: StrapiMedia | null;
  image: StrapiMedia | null;
  content: BlocksNode[] | null;
}

interface StrapiListResponse<T> {
  data: T[];
  meta: { pagination: { page: number; pageSize: number; pageCount: number; total: number } };
}

/* -------------------------------------------------------------------------- */
/*  Fetching                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Without STRAPI_URL the theme renders the bundled demo content
 * (src/data/demo-content.json + public/uploads), an export of the seeded
 * Strapi project. Set STRAPI_URL to read live content from Strapi instead.
 */
const baseUrl = (STRAPI_URL ?? '').replace(/\/+$/, '');
const useDemoContent = baseUrl === '';

async function fetchCollection<T>(endpoint: string, params: Record<string, string>): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let pageCount = 1;

  do {
    const query = new URLSearchParams({
      ...params,
      'pagination[page]': String(page),
      'pagination[pageSize]': '100',
    });
    const url = `${baseUrl}/api/${endpoint}?${query}`;

    let response: Response;
    try {
      response = await fetch(url, {
        headers: STRAPI_API_TOKEN ? { Authorization: `Bearer ${STRAPI_API_TOKEN}` } : {},
      });
    } catch (cause) {
      throw new Error(
        `Could not reach Strapi at ${baseUrl}. Start the Strapi server and check STRAPI_URL in your .env file.`,
        { cause },
      );
    }
    if (!response.ok) {
      throw new Error(
        `Strapi responded with ${response.status} ${response.statusText} for /api/${endpoint}. ` +
          'Check that the content type exists and that the Public role (or STRAPI_API_TOKEN) can read it.',
      );
    }

    const json = (await response.json()) as StrapiListResponse<T>;
    items.push(...json.data);
    pageCount = json.meta.pagination.pageCount;
    page += 1;
  } while (page <= pageCount);

  return items;
}

/**
 * Collections are small, so each one is loaded in full and filtered in memory.
 * Production builds reuse a single request per collection; the dev server
 * refetches on every page load so edits made in Strapi show up immediately.
 */
const cache = new Map<string, Promise<unknown[]>>();

function loadCollection<T>(endpoint: string, params: Record<string, string>): Promise<T[]> {
  if (useDemoContent) {
    return Promise.resolve((demoContent as unknown as Record<string, T[]>)[endpoint] ?? []);
  }
  if (!import.meta.env.PROD) return fetchCollection<T>(endpoint, params);
  if (!cache.has(endpoint)) cache.set(endpoint, fetchCollection<T>(endpoint, params));
  return cache.get(endpoint) as Promise<T[]>;
}

/* -------------------------------------------------------------------------- */
/*  Blogs                                                                      */
/* -------------------------------------------------------------------------- */

export interface BlogQuery {
  /** `true` returns only featured posts, `false` only non-featured ones. */
  featured?: boolean;
  /** Leave one post out, e.g. the post currently being read. */
  excludeSlug?: string;
  limit?: number;
}

/** Blog posts, newest first. */
export async function getBlogs({ featured, excludeSlug, limit }: BlogQuery = {}): Promise<Blog[]> {
  let blogs = await loadCollection<Blog>('blogs', { sort: 'createdAt:desc', 'populate[0]': 'image' });
  if (featured !== undefined) blogs = blogs.filter((blog) => Boolean(blog.isFeatured) === featured);
  if (excludeSlug) blogs = blogs.filter((blog) => blog.slug !== excludeSlug);
  return limit ? blogs.slice(0, limit) : blogs;
}

/* -------------------------------------------------------------------------- */
/*  Services                                                                   */
/* -------------------------------------------------------------------------- */

/** Services, newest first. */
export async function getServices({ limit }: { limit?: number } = {}): Promise<Service[]> {
  const services = await loadCollection<Service>('services', {
    sort: 'createdAt:desc',
    'populate[0]': 'icon',
    'populate[1]': 'image',
  });
  return limit ? services.slice(0, limit) : services;
}

/* -------------------------------------------------------------------------- */
/*  Media & formatting helpers                                                 */
/* -------------------------------------------------------------------------- */

/** Strapi returns relative upload paths for the local provider and absolute ones for cloud providers. */
export function mediaUrl(path: string): string {
  return /^(https?:)?\/\//.test(path) ? path : `${baseUrl}${path}`;
}

/** `srcset` built from the responsive formats Strapi generated for an upload. */
export function mediaSrcset(media: StrapiMedia): string | undefined {
  if (!media.formats || !media.width) return undefined;
  const candidates = Object.values(media.formats)
    .filter((format) => format.width < (media.width as number))
    .sort((a, b) => a.width - b.width)
    .map((format) => `${mediaUrl(format.url)} ${format.width}w`);
  if (candidates.length === 0) return undefined;
  return [...candidates, `${mediaUrl(media.url)} ${media.width}w`].join(', ');
}

/** "2025-08-17" -> "August 17, 2025" */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date));
}
