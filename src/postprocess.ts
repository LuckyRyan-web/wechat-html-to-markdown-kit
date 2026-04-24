import type { ResolvedConvertOptions } from './types.js';

export function postprocessMarkdown(
    markdown: string,
    opts: Partial<ResolvedConvertOptions> = {}
): string {
    let md = String(markdown || '')
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{4,}/g, '\n\n\n');

    if (opts.convertFakeLists) {
        md = convertFakeLists(md);
    }

    if (opts.removeWechatFooter) {
        md = removeWechatFooters(md);
    }

    md = md
        .replace(/\n{3,}/g, '\n\n')
        .replace(/^[ \t]+/gm, '')
        .trim();

    return `${md}\n`;
}

function convertFakeLists(md: string): string {
    return md
        .replace(/^\s*[•●◦▪■◆·]\s*/gm, '- ')
        .replace(/^\s*[（(]?([0-9]{1,2}|[一二三四五六七八九十]{1,3})[）)、.．]\s+/gm, '$1. ')
        .replace(/^\s*([①②③④⑤⑥⑦⑧⑨⑩])\s*/gm, (_, n: CircleNumber) => `${circleNumberToArabic(n)}. `);
}

function removeWechatFooters(md: string): string {
    const footerPatterns = [
        /^继续滑动看下一个\s*$/gm,
        /^阅读原文\s*$/gm,
        /^喜欢此内容的人还喜欢\s*$/gm,
        /^微信扫一扫\s*关注该公众号\s*$/gm,
        /^预览时标签不可点\s*$/gm
    ];

    let out = md;
    for (const pattern of footerPatterns) out = out.replace(pattern, '');
    return out;
}

type CircleNumber = '①' | '②' | '③' | '④' | '⑤' | '⑥' | '⑦' | '⑧' | '⑨' | '⑩';

function circleNumberToArabic(value: CircleNumber): number {
    return {
        '①': 1,
        '②': 2,
        '③': 3,
        '④': 4,
        '⑤': 5,
        '⑥': 6,
        '⑦': 7,
        '⑧': 8,
        '⑨': 9,
        '⑩': 10
    }[value];
}
