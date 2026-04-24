import TurndownService from 'turndown';
import turndownPluginGfm from 'turndown-plugin-gfm';
import type { ResolvedConvertOptions } from './types.js';

const { gfm } = turndownPluginGfm;

export function createTurndownService(opts: ResolvedConvertOptions): TurndownService {
    const turndown = new TurndownService({
        headingStyle: 'atx',
        codeBlockStyle: 'fenced',
        fence: '```',
        bulletListMarker: '-',
        emDelimiter: '*',
        strongDelimiter: '**',
        linkStyle: 'inlined',
        preformattedCode: true,
        ...opts.turndown
    });

    turndown.use(gfm);

    turndown.addRule('wechatImage', {
        filter: 'img',
        replacement(content, node) {
            const src = attr(node, 'src');
            if (!src) return '';
            const alt = escapeMarkdown(attr(node, 'alt') || 'image');
            return `![${alt}](${src})`;
        }
    });

    turndown.addRule('obsidianHighlight', {
        filter: 'mark',
        replacement(content) {
            const value = content.trim();
            return value ? `==${value}==` : '';
        }
    });

    turndown.addRule('alignmentBlock', {
        filter(node) {
            return Boolean(opts.keepAlignment && attr(node, 'data-md-align'));
        },
        replacement(content, node) {
            const align = attr(node, 'data-md-align');
            const text = content.trim();
            if (!text) return '';
            // 只有在保真/对齐模式下才有意保留少量原始 HTML。
            return `\n<p align="${align}">${escapeHtml(text)}</p>\n`;
        }
    });

    turndown.addRule('emptyAnchor', {
        filter(node) {
            return node.nodeName === 'A' && !attr(node, 'href');
        },
        replacement(content) {
            return content;
        }
    });

    turndown.addRule('wechatLineBreaks', {
        filter: 'br',
        replacement() {
            return '\n';
        }
    });

    return turndown;
}

function attr(node: HTMLElement, name: string): string {
    if (!node || typeof node.getAttribute !== 'function') return '';
    return node.getAttribute(name) || '';
}

function escapeMarkdown(value: unknown = ''): string {
    return String(value)
        .replace(/[\[\]\\]/g, '\\$&')
        .trim();
}

function escapeHtml(value: unknown = ''): string {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
