import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { convertWechatHtmlToMarkdown } from '../dist/index.js';

test('published entry converts wechat-like article html', () => {
    const html = `
    <html>
      <head><meta property="og:title" content="测试文章" /></head>
      <body>
        <div id="js_content">
          <p>正文 <span style="font-weight:bold;">重点</span></p>
        </div>
      </body>
    </html>`;

    const { markdown } = convertWechatHtmlToMarkdown(html);
    assert.match(markdown, /title: "测试文章"/);
    assert.match(markdown, /正文 \*\*重点\*\*/);
});

test('published bin points to compiled cli with shebang', async () => {
    const packageJson = JSON.parse(
        await readFile(new URL('../package.json', import.meta.url), 'utf8')
    );
    assert.equal(packageJson.bin['wechat-md'], './dist/cli.js');

    const cli = await readFile(new URL('../dist/cli.js', import.meta.url), 'utf8');
    assert.match(cli, /^#!\/usr\/bin\/env node/);
});
