import type { Cheerio, CheerioAPI } from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { ResolvedConvertOptions } from './types.js';

type StyleMap = Record<string, string>;
type MutableNode = AnyNode & {
    attribs?: Record<string, string>;
    data?: string;
    name?: string;
    tagName?: string;
};

const INLINE_TAGS = new Set([
    'span',
    'font',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'mark',
    'a'
]);

const REMOVE_SELECTORS = [
    'script',
    'style',
    'link',
    'meta',
    'noscript',
    'input',
    'button',
    'canvas',
    'svg',
    '.rich_media_tool',
    '.rich_media_meta_list',
    '.qr_code_pc',
    'mp-common-profile',
    'mp-style-type',
    'mpchecktext',
    '[style*="display:none"]',
    '[style*="display: none"]'
];

/**
 * 在转 Markdown 前归一化微信公众号文章 HTML。
 * 这里会有意把视觉 CSS 转成更适合 Markdown 表达的语义结构。
 */
export function normalizeWechatHtml(
    $: CheerioAPI,
    $root: Cheerio<AnyNode>,
    opts: ResolvedConvertOptions
): { html: string; warnings: string[] } {
    const warnings: string[] = [];

    // 在脱离原 DOM 的副本上处理，避免修改调用方状态。
    const $work = $root.clone();
    const $wrap = $('<div data-wechat-md-root="true"></div>');
    $wrap.append($work);

    removeNoise($, $wrap);
    normalizeMedia($, $wrap, opts, warnings);
    convertVisualInlineStyles($, $wrap, opts);
    convertCodeBlocks($, $wrap);
    convertStyledHeadings($, $wrap, opts);
    convertStyledQuotes($, $wrap);
    normalizeLinks($, $wrap);
    cleanupAttributes($, $wrap, opts);
    unwrapDecorativeNodes($, $wrap);
    removeEmptyNodes($, $wrap);

    return {
        html: $wrap.html() || '',
        warnings
    };
}

function removeNoise($: CheerioAPI, $root: Cheerio<AnyNode>): void {
    $root.find(REMOVE_SELECTORS.join(',')).remove();

    // 移除 HTML 注释。
    $root
        .find('*')
        .contents()
        .each((_, node) => {
            if (node.type === 'comment') $(node).remove();
        });
}

function normalizeMedia(
    $: CheerioAPI,
    $root: Cheerio<AnyNode>,
    opts: ResolvedConvertOptions,
    warnings: string[]
): void {
    $root.find('img').each((_, node) => {
        const $img = $(node);
        const src = pickFirst(
            opts.image?.preferDataSrc ? $img.attr('data-src') : undefined,
            $img.attr('data-original'),
            $img.attr('data-backsrc'),
            $img.attr('src')
        );

        if (!src) {
            warnings.push('发现没有 src/data-src 的 <img>，已移除。');
            $img.remove();
            return;
        }

        const alt = cleanText(
            $img.attr('alt') || $img.attr('title') || opts.image?.altFallback || 'image'
        );
        $img.attr('src', src);
        $img.attr('alt', alt);
    });

    $root.find('video, iframe, mp-video').each((_, node) => {
        const $node = $(node);
        const src = pickFirst(
            $node.attr('src'),
            $node.attr('data-src'),
            $node.attr('data-cover'),
            $node.attr('poster')
        );
        const label = $node.is('mp-video') ? '微信视频' : '内嵌内容';
        if (src) {
            $node.replaceWith(`<p><a href="${escapeHtmlAttr(src)}">${label}</a></p>`);
        } else {
            $node.remove();
        }
    });
}

function convertVisualInlineStyles(
    $: CheerioAPI,
    $root: Cheerio<AnyNode>,
    opts: ResolvedConvertOptions
): void {
    $root.find('[style]').each((_, node) => {
        const $el = $(node);
        const style = parseStyle($el.attr('style'));
        const tag = getTagName(node);

        if (opts.keepAlignment && style['text-align']) {
            const align = style['text-align'].toLowerCase();
            if (['center', 'right'].includes(align)) {
                $el.attr('data-md-align', align);
            }
        }

        if (
            opts.convertHighlights &&
            hasBackgroundHighlight(style) &&
            INLINE_TAGS.has(tag) &&
            !$el.parents('mark').length
        ) {
            $el.replaceWith(`<mark>${$el.html() || ''}</mark>`);
            return;
        }

        if (isBoldStyle(style) && INLINE_TAGS.has(tag) && !$el.parents('strong,b').length) {
            $el.replaceWith(`<strong>${$el.html() || ''}</strong>`);
            return;
        }

        if (isItalicStyle(style) && INLINE_TAGS.has(tag) && !$el.parents('em,i').length) {
            $el.replaceWith(`<em>${$el.html() || ''}</em>`);
        }
    });
}

function convertCodeBlocks($: CheerioAPI, $root: Cheerio<AnyNode>): void {
    // 微信代码块有时只是带等宽字体样式的普通 <section> 或 <p>。
    $root.find('[style]').each((_, node) => {
        const $el = $(node);
        const style = parseStyle($el.attr('style'));
        const family = String(style['font-family'] || '').toLowerCase();
        const bg = String(style['background'] || style['background-color'] || '').toLowerCase();
        const text = cleanText($el.text());

        if (
            text.length > 0 &&
            text.includes('\n') &&
            /monospace|consolas|menlo|monaco|courier/.test(family) &&
            !hasAncestor($el, 'pre, code')
        ) {
            $el.replaceWith(`<pre><code>${escapeHtml($el.text())}</code></pre>`);
            return;
        }

        if (
            text.length > 0 &&
            bg.includes('#f') &&
            /monospace|consolas|menlo|monaco|courier/.test(family)
        ) {
            $el.replaceWith(`<code>${escapeHtml(text)}</code>`);
        }
    });
}

function convertStyledHeadings(
    $: CheerioAPI,
    $root: Cheerio<AnyNode>,
    opts: ResolvedConvertOptions
): void {
    if (!opts.headingHeuristic) return;

    $root.find('p, section, div').each((_, node) => {
        const $el = $(node);
        if (hasAncestor($el, 'pre, code, table, li, blockquote')) return;
        if ($el.find('img, video, iframe, table').length) return;

        const text = cleanText($el.text());
        if (!isPotentialHeadingText(text)) return;

        const style = parseStyle($el.attr('style'));
        const score = headingScore($, $el, style);

        if (score >= 3) {
            const level = score >= 5 ? 2 : 3;
            $el.replaceWith(`<h${level}>${$el.html() || escapeHtml(text)}</h${level}>`);
        }
    });
}

function convertStyledQuotes($: CheerioAPI, $root: Cheerio<AnyNode>): void {
    $root.find('p, section, div').each((_, node) => {
        const $el = $(node);
        if (hasAncestor($el, 'blockquote, pre, code, table')) return;
        const style = parseStyle($el.attr('style'));
        const hasLeftBorder = /border-left/.test(String($el.attr('style') || ''));
        const hasQuoteBg = hasBackgroundHighlight(style) && cleanText($el.text()).length > 20;

        if (hasLeftBorder || hasQuoteBg) {
            const text = cleanText($el.text());
            // 避免把很短的装饰标签误转成引用块。
            if (text.length >= 12) {
                $el.replaceWith(`<blockquote>${$el.html() || escapeHtml(text)}</blockquote>`);
            }
        }
    });
}

function normalizeLinks($: CheerioAPI, $root: Cheerio<AnyNode>): void {
    $root.find('a').each((_, node) => {
        const $a = $(node);
        const href = cleanText($a.attr('href') || $a.attr('data-link') || '');
        if (!href || href.startsWith('javascript:')) {
            $a.replaceWith($a.html() || $a.text());
            return;
        }
        $a.attr('href', href);
    });
}

function cleanupAttributes(
    $: CheerioAPI,
    $root: Cheerio<AnyNode>,
    opts: ResolvedConvertOptions
): void {
    const allowedAttrs: Record<string, Set<string>> = {
        a: new Set(['href', 'title']),
        img: new Set(['src', 'alt', 'title']),
        th: new Set(['align']),
        td: new Set(['align']),
        code: new Set(['class']),
        p: new Set(opts.keepAlignment ? ['data-md-align'] : []),
        div: new Set(opts.keepAlignment ? ['data-md-align'] : []),
        section: new Set(opts.keepAlignment ? ['data-md-align'] : [])
    };

    $root.find('*').each((_, node) => {
        const $el = $(node);
        const tag = getTagName(node);
        const allowed = allowedAttrs[tag] || new Set();

        for (const attr of Object.keys((node as MutableNode).attribs || {})) {
            if (!allowed.has(attr)) $el.removeAttr(attr);
        }
    });
}

function unwrapDecorativeNodes($: CheerioAPI, $root: Cheerio<AnyNode>): void {
    // 对没有语义的微信装饰性 <section>/<span>/<font> 包裹层做扁平化处理。
    $root.find('font').each((_, node) => {
        $(node).replaceWith($(node).html() || $(node).text());
    });

    $root.find('span').each((_, node) => {
        const $el = $(node);
        if (Object.keys((node as MutableNode).attribs || {}).length === 0) {
            $el.replaceWith($el.html() || $el.text());
        }
    });

    $root.find('section').each((_, node) => {
        const $el = $(node);
        const attrs = Object.keys((node as MutableNode).attribs || {});
        if (attrs.length === 0 && !hasDirectText($el) && $el.children().length === 1) {
            $el.replaceWith($el.html() || '');
        }
    });
}

function removeEmptyNodes($: CheerioAPI, $root: Cheerio<AnyNode>): void {
    $root.find('p, section, div').each((_, node) => {
        const $el = $(node);
        const hasMedia = $el.find('img, video, iframe, table').length > 0;
        const text = cleanText($el.text());
        if (!hasMedia && text === '') {
            $el.remove();
        }
    });
}

function headingScore($: CheerioAPI, $el: Cheerio<AnyNode>, style: StyleMap): number {
    let score = 0;
    const rawStyle = String($el.attr('style') || '').toLowerCase();
    const fontSize = parseFloat(String(style['font-size'] || '').replace('px', ''));
    const text = cleanText($el.text());

    if (fontSize >= 20) score += 3;
    else if (fontSize >= 17) score += 2;
    else if (fontSize >= 15) score += 1;

    if (isBoldStyle(style)) score += 2;
    if ($el.children().length === 1 && $el.children('strong,b').length === 1) score += 2;
    if ($el.find('strong,b').length && text.length <= 48) score += 1;
    if (/border-left|border-bottom/.test(rawStyle)) score += 2;
    if (String(style['text-align'] || '').toLowerCase() === 'center' && text.length <= 48)
        score += 1;
    if (/^(第?[一二三四五六七八九十0-9]+[、.．]|[一二三四五六七八九十0-9]+\s)/.test(text))
        score += 1;

    return score;
}

function isPotentialHeadingText(text: string): boolean {
    if (!text) return false;
    if (text.length < 2 || text.length > 80) return false;
    if (/[。！？.!?]$/.test(text) && text.length > 25) return false;
    return true;
}

function hasBackgroundHighlight(style: StyleMap): boolean {
    const background = String(style.background || style['background-color'] || '').toLowerCase();
    if (!background) return false;
    if (['transparent', 'none', 'rgba(0,0,0,0)', 'rgba(0, 0, 0, 0)'].includes(background))
        return false;
    return true;
}

function isBoldStyle(style: StyleMap): boolean {
    const weight = String(style['font-weight'] || '').toLowerCase();
    return weight === 'bold' || weight === 'bolder' || Number.parseInt(weight, 10) >= 600;
}

function isItalicStyle(style: StyleMap): boolean {
    return String(style['font-style'] || '').toLowerCase() === 'italic';
}

function parseStyle(style: unknown = ''): StyleMap {
    const out: StyleMap = {};
    for (const part of String(style).split(';')) {
        const idx = part.indexOf(':');
        if (idx === -1) continue;
        const key = part.slice(0, idx).trim().toLowerCase();
        const value = part.slice(idx + 1).trim();
        if (key) out[key] = value;
    }
    return out;
}

function hasAncestor($el: Cheerio<AnyNode>, selector: string): boolean {
    return $el.parents(selector).length > 0;
}

function hasDirectText($el: Cheerio<AnyNode>): boolean {
    return $el
        .contents()
        .toArray()
        .some((node) => node.type === 'text' && cleanText((node as MutableNode).data).length > 0);
}

function getTagName(node: AnyNode): string {
    const current = node as MutableNode;
    return String(current.tagName || current.name || '').toLowerCase();
}

function cleanText(value: unknown = ''): string {
    return String(value)
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t\r\n]+/g, ' ')
        .trim();
}

function pickFirst(...values: Array<string | undefined>): string | undefined {
    return values.find((value) => typeof value === 'string' && value.trim() !== '');
}

function escapeHtml(value: unknown = ''): string {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeHtmlAttr(value: unknown = ''): string {
    return escapeHtml(value).replace(/"/g, '&quot;');
}
