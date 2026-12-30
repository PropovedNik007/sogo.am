import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import PageMeta from './PageMeta.svelte';
import { siteSchema } from './profile.js';
import { cv } from '../content/cv.js';
import { PROFILE_IMAGE, SHARE_CARD, SITE_URL, absoluteUrl } from './site.js';

const page = { path: '/diy', title: 'DIY', description: 'Things made by hand.' };

/**
 * Every `<meta>` in the rendered head, by its `property` or `name`.
 * @param {Record<string, unknown>} [props]
 * @returns {Map<string, string>}
 */
function metaTags(props = {}) {
	const { head } = render(PageMeta, { props: { ...page, ...props } });
	return new Map(
		[...head.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)"/g)].map(
			([, key, content]) => [key, content]
		)
	);
}

/**
 * Pixel size of a JPEG, from its start-of-frame segment.
 * @param {Buffer} file
 */
function jpegSize(file) {
	let at = 2;
	while (at < file.length) {
		const marker = file[at + 1];
		// SOF0–SOF15, without the tables and extensions that share the range.
		if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
			return { width: file.readUInt16BE(at + 7), height: file.readUInt16BE(at + 5) };
		at += 2 + file.readUInt16BE(at + 2);
	}
	throw new Error('no frame header');
}

describe('page meta', () => {
	it('shares the site card by default, with its size and alt text', () => {
		const meta = metaTags();
		expect(meta.get('og:image')).toBe(`${SITE_URL}/${SHARE_CARD.src}`);
		expect(meta.get('og:image:width')).toBe('1200');
		expect(meta.get('og:image:height')).toBe('630');
		expect(meta.get('og:image:alt')).toBe(SHARE_CARD.alt);
		expect(meta.get('twitter:card')).toBe('summary_large_image');
	});

	it('claims no size or alt text for an image a page brings itself', () => {
		const meta = metaTags({ image: 'images/projects/example.webp' });
		expect(meta.get('og:image')).toBe(`${SITE_URL}/images/projects/example.webp`);
		expect(meta.has('og:image:width')).toBe(false);
		expect(meta.has('og:image:height')).toBe(false);
		expect(meta.has('og:image:alt')).toBe(false);
		expect(meta.get('twitter:card')).toBe('summary_large_image');
	});

	it('gives a noindex page no preview', () => {
		const meta = metaTags({ noindex: true });
		expect(meta.get('robots')).toBe('noindex');
		expect([...meta.keys()].filter((key) => /^(og|twitter):/.test(key))).toEqual([]);
	});
});

describe('share card', () => {
	it('is a JPEG of the size the tags claim, light enough for link previews', () => {
		const file = readFileSync(`static/${SHARE_CARD.src}`);
		expect(jpegSize(file)).toEqual({ width: SHARE_CARD.width, height: SHARE_CARD.height });
		expect(file.length).toBeLessThan(200_000);
	});

	it('names the person it shows', () => {
		expect(SHARE_CARD.alt).toContain(cv.name);
	});

	it('leaves the photo as the image of the person', () => {
		const person = siteSchema['@graph'].find((node) => node['@type'] === 'Person');
		expect(person).toMatchObject({ image: absoluteUrl(`/${PROFILE_IMAGE}`) });
	});
});
