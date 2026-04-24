import * as cheerio from 'cheerio';
import type { Cheerio, CheerioAPI } from 'cheerio';
import type { AnyNode } from 'domhandler';
import { normalizeWechatHtml } from './normalizers.js';
import { createTurndownService } from './turndown.js';
import { postprocessMarkdown } from './postprocess.js';
import { toFrontmatter } from './frontmatter.js';
import type { ConvertOptions, ConvertResult, ResolvedConvertOptions } from './types.js';

export type { ConvertMode, ConvertOptions, ConvertResult, ImageOptions } from './types.js';

const DEFAULT_OPTIONS: ResolvedConvertOptions = {
    selector: undefined,
    frontmatter: true,
    frontmatterData: {},
    sourceUrl: undefined,
    mode: 'readable', // 可选：clean | readable | faithful
    headingHeuristic: true,
    keepAlignment: false,
    convertHighlights: true,
    convertFakeLists: true,
    removeWechatFooter: true,
    image: {
        preferDataSrc: true,
        altFallback: 'image'
    },
    turndown: {}
};

export function convertWechatHtmlToMarkdown(
    html: string,
    options: ConvertOptions = {}
): ConvertResult {
    if (typeof html !== 'string') {
        throw new TypeError('convertWechatHtmlToMarkdown(html): html must be a string');
    }

    const opts = mergeOptions(DEFAULT_OPTIONS, options);
    const $ = cheerio.load(html, {
        decodeEntities: false,
        xmlMode: false
    } as cheerio.CheerioOptions & { decodeEntities: boolean });

    const meta = extractMeta($, opts);
    const $root = selectArticleRoot($, opts);

    const { html: normalizedHtml, warnings } = normalizeWechatHtml($, $root, opts);
    const turndown = createTurndownService(opts);

    let markdown = turndown.turndown(normalizedHtml);
    markdown = postprocessMarkdown(markdown, opts);

    if (opts.frontmatter) {
        markdown = `${toFrontmatter({ ...meta, ...opts.frontmatterData })}\n\n${markdown}`;
    }

    return { markdown, normalizedHtml, meta, warnings };
}

export default convertWechatHtmlToMarkdown;

function mergeOptions(
    base: ResolvedConvertOptions,
    overrides: ConvertOptions
): ResolvedConvertOptions {
    return {
        ...base,
        ...overrides,
        image: {
            ...base.image,
            ...(overrides.image || {})
        },
        turndown: {
            ...base.turndown,
            ...(overrides.turndown || {})
        },
        frontmatterData: {
            ...base.frontmatterData,
            ...(overrides.frontmatterData || {})
        }
    };
}

function selectArticleRoot($: CheerioAPI, opts: ResolvedConvertOptions): Cheerio<AnyNode> {
    if (opts.selector) {
        const $picked = $(opts.selector).first();
        if ($picked.length) return $picked;
    }

    const selectors = [
        '#js_content',
        '.rich_media_content',
        'article',
        '#activity-detail .rich_media_area_primary_inner',
        'body'
    ];

    for (const selector of selectors) {
        const $picked = $(selector).first();
        if ($picked.length) return $picked;
    }

    return $.root();
}

function extractMeta($: CheerioAPI, opts: ResolvedConvertOptions): Record<string, unknown> {
    const title = cleanText(
        $('meta[property="og:title"]').attr('content') ||
            $('#activity-name').text() ||
            $('h1.rich_media_title').text() ||
            $('title').text()
    );

    const author = cleanText(
        $('meta[name="author"]').attr('content') ||
            $('#js_name').text() ||
            $('.rich_media_meta_text').first().text()
    );

    const publishTime = cleanText(
        $('#publish_time').text() ||
            $('meta[property="article:published_time"]').attr('content') ||
            $('meta[name="publish_time"]').attr('content')
    );

    const description = cleanText(
        $('meta[property="og:description"]').attr('content') ||
            $('meta[name="description"]').attr('content')
    );

    return Object.fromEntries(
        Object.entries({
            title,
            author,
            publishTime,
            source: '微信公众号',
            sourceUrl: opts.sourceUrl,
            description
        }).filter(
            ([, value]) => value !== undefined && value !== null && String(value).trim() !== ''
        )
    );
}

function cleanText(value: unknown = ''): string {
    return String(value)
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t\n\r]+/g, ' ')
        .trim();
}
