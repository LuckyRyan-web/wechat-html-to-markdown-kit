#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { convertWechatHtmlToMarkdown } from './index.js';

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    const input = args.find((arg) => !arg.startsWith('-'));

    if (!input || args.includes('-h') || args.includes('--help')) {
        printHelp();
        process.exit(input ? 0 : 1);
    }

    const output =
        readOption(args, '-o') || readOption(args, '--output') || defaultOutputPath(input);
    const selector = readOption(args, '--selector');
    const sourceUrl = readOption(args, '--source-url');
    const noFrontmatter = args.includes('--no-frontmatter');
    const keepAlignment = args.includes('--keep-alignment');

    const html = await readFile(input, 'utf8');
    const result = convertWechatHtmlToMarkdown(html, {
        selector,
        sourceUrl,
        keepAlignment,
        frontmatter: !noFrontmatter
    });

    await writeFile(output, result.markdown, 'utf8');
    console.log(`Wrote ${output}`);

    if (result.warnings.length) {
        console.warn(`Warnings:\n- ${result.warnings.join('\n- ')}`);
    }
}

function readOption(args: string[], shortOrLong: string): string | undefined {
    const index = args.indexOf(shortOrLong);
    if (index === -1) return undefined;
    return args[index + 1];
}

function defaultOutputPath(input: string): string {
    const ext = extname(input);
    return join(dirname(input), `${basename(input, ext)}.md`);
}

function printHelp(): void {
    console.log(`Usage:
  wechat-md article.html -o article.md

Options:
  -o, --output <path>       Output markdown path
  --selector <css>          Article content selector, default: #js_content/.rich_media_content/article/body
  --source-url <url>        Add source URL to frontmatter
  --keep-alignment          Preserve center/right alignment as minimal raw HTML
  --no-frontmatter          Disable YAML frontmatter
`);
}

main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
});
