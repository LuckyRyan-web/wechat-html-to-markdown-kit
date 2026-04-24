import assert from 'node:assert/strict';
import test from 'node:test';
import { convertWechatHtmlToMarkdown } from '../dist/index.js';

test('converts a minimal wechat-like article', () => {
    const html = `
    <html>
      <head><meta property="og:title" content="测试文章" /></head>
      <body>
        <div id="js_content">
          <p style="text-align:center;font-weight:bold;font-size:20px;">一级小标题</p>
          <p>正文 <span style="font-weight:bold;">重点</span></p>
          <p><img data-src="https://example.com/a.png" alt="图" /></p>
          <p>• 列表项</p>
        </div>
      </body>
    </html>`;

    const { markdown } = convertWechatHtmlToMarkdown(html);
    assert.match(markdown, /title: "测试文章"/);
    assert.match(markdown, /## 一级小标题/);
    assert.match(markdown, /正文 \*\*重点\*\*/);
    assert.match(markdown, /!\[图\]\(https:\/\/example\.com\/a\.png\)/);
    assert.match(markdown, /- 列表项/);
});
