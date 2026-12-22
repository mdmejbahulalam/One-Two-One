import { describe, expect, it } from 'vitest';
import { checkSvg } from './svg';

const safe = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
  <defs><linearGradient id="g"><stop offset="0" stop-color="#6e56cf"/></linearGradient></defs>
  <rect width="10" height="10" fill="url(#g)"/><use href="#g"/>
</svg>`;

describe('checkSvg', () => {
  it('accepts a plain logo with internal references', () => {
    expect(checkSvg(safe)).toEqual({ ok: true });
  });

  it.each([
    ['script', '<svg><script>alert(1)</script></svg>'],
    ['event handler', '<svg><rect onload="alert(1)"/></svg>'],
    ['javascript url', '<svg><a href="javascript:alert(1)"><rect/></a></svg>'],
    ['external href', '<svg><image href="https://evil.example/x.png"/></svg>'],
    ['xlink external', '<svg><use xlink:href="http://evil.example/s.svg#a"/></svg>'],
    ['foreignObject', '<svg><foreignObject><div>hi</div></foreignObject></svg>'],
    ['style element', '<svg><style>@import url(https://x)</style></svg>'],
    ['external url()', '<svg><rect fill="url(https://evil.example/p)"/></svg>'],
    ['entity', '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>'],
    ['animated href', '<svg><a><animate attributeName="href" to="javascript:alert(1)"/></a></svg>'],
    ['not svg', '<html><body></body></html>'],
    ['unclosed', '<svg>'],
  ])('rejects %s', (_label, markup) => {
    expect(checkSvg(markup).ok).toBe(false);
  });
});
