// Runs the workflow logic on sample data with mocked Claude answers. Run: node test.js
const assert = require('assert');
const L = require('./logic');

const answer = (data, stop = 'end_turn') => ({ type: 'message', stop_reason: stop,
  content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(data) }] });
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ' + name); };

test('readClaude handles errors, refusals and schema failures', () => {
  assert.equal(L.readClaude({ type: 'error', error: { message: 'overloaded' } }).ok, false);
  assert.equal(L.readClaude(answer({}, 'refusal')).problem, 'Claude declined this request');
  assert.equal(L.readClaude(answer({}, 'schema_enforcement_failed')).ok, false);
  assert.equal(L.readClaude(answer({}, 'max_tokens')).problem, 'Answer was cut off');
  assert.deepEqual(L.readClaude(answer({ a: 1 })).data, { a: 1 });
});
test('claudeBody adds a PDF document block and structured output format', () => {
  const b = L.claudeBody({ model: 'claude-opus-5-6', system: 's', user: 'u', schema: { type: 'object' }, pdfBase64: 'QUJD' });
  assert.equal(b.messages[0].content[0].type, 'document');
  assert.equal(b.output_config.format.type, 'json_schema');
  assert.equal(b.fallbacks, 'default');
});

const IS = { NOW: '2026-12-23T07:00:00.000Z', MAX_AGE_DAYS: 3, MAX_NEW_PER_RUN: 2, BRAND: 'Acme Coffee', BRAND_VOICE: 'warm, plain English',
  BRAND_COLOR: '6B3E26', TEXT_COLOR: 'FFFFFF', CLOUDINARY_CLOUD: 'demo', FALLBACK_IMAGE: 'https://example.com/bg.jpg', APPROVAL_URL: 'http://localhost:5678/webhook/ig-approval' };
test('new articles only: not saved before, not too old, newest first, capped', () => {
  const feed = [
    { title: 'Old', link: 'https://b.example/old', isoDate: '2026-12-10T08:00:00Z' },
    { title: 'Done', link: 'https://b.example/done', isoDate: '2026-12-22T08:00:00Z' },
    { title: 'A', link: 'https://b.example/a#top', isoDate: '2026-12-21T08:00:00Z' },
    { title: 'A again', link: 'https://b.example/a', isoDate: '2026-12-21T08:00:00Z' },
    { title: 'B', link: 'https://b.example/b', isoDate: '2026-12-22T09:00:00Z' },
    { title: 'C', link: 'https://b.example/c', isoDate: '2026-12-20T09:00:00Z' },
  ];
  const picks = L.pickArticles(feed, [{ link: 'https://b.example/done' }], IS);
  assert.deepEqual(picks.map((p) => p.title), ['B', 'A']);
  assert.equal(picks[1].link, 'https://b.example/a');
});
test('article page: text from <article>, og:image, scripts removed', () => {
  const p = L.readArticle('<html><head><meta property="og:image" content="https://b.example/i.jpg?w=1&amp;h=2"></head><body><nav>Menu</nav>' +
    '<article><h1>Roast guide</h1><script>alert(1)</script><p>Light roasts keep more acidity &amp; fruit.</p></article></body></html>');
  assert.equal(p.image, 'https://b.example/i.jpg?w=1&h=2');
  assert.equal(p.text, 'Roast guide Light roasts keep more acidity & fruit.');
});
const draftAnswer = { post_headline: 'Light, medium or dark?', caption: 'Which roast suits you? Our guide explains acidity, body and sweetness.',
  hashtags: ['#coffee', 'roasting', 'coffee', 'specialty coffee', 'brew', 'beans', 'extra'], alt_text: 'Three bowls of coffee beans from light to dark',
  stories: [{ headline: 'Pick your roast', body: 'Three styles, three tastes.' }, { headline: 'Light', body: 'Bright and fruity.' }, { headline: 'Dark', body: 'Bold and smoky.' }] };
const page = { image: 'https://b.example/i.jpg', text: 'x'.repeat(400) };
const art = { link: 'https://b.example/roast', title: 'Roast guide', published: '2026-12-22T08:00:00.000Z' };
test('draft: hashtags cleaned and capped at 5, link-in-bio added, 4:5 and 9:16 images', () => {
  const r = L.buildDraft(art, page, { ok: true, data: JSON.parse(JSON.stringify(draftAnswer)) }, IS, 'tok1');
  assert.equal(r.status, 'pending');
  assert.equal(r.hashtags, '#coffee #roasting #specialtycoffee #brew #beans');
  assert.match(r.caption, /link in bio\.\n\n#coffee/);
  assert.match(r.post_image, /^https:\/\/res\.cloudinary\.com\/demo\/image\/fetch\/c_fill,g_auto,w_1080,h_1350\//);
  assert.match(r.post_image, /Light%252C%20medium%20or%20dark%3F/);
  assert.ok(r.post_image.endsWith('/' + encodeURIComponent('https://b.example/i.jpg')));
  const stories = JSON.parse(r.story_json);
  assert.equal(stories.length, 3);
  assert.match(stories[2].body, /link in bio/);
  assert.match(stories[0].image, /w_1080,h_1920/);
});
test('draft fails safely: short page, Claude problem, too few slides', () => {
  assert.equal(L.buildDraft(art, { text: 'short' }, { ok: true, data: draftAnswer }, IS, 't').reason, 'Could not read the article page');
  assert.equal(L.buildDraft(art, page, { ok: false, problem: 'Answer was cut off' }, IS, 't').status, 'failed');
  const two = Object.assign({}, draftAnswer, { stories: draftAnswer.stories.slice(0, 2) });
  assert.match(L.buildDraft(art, page, { ok: true, data: two }, IS, 't').reason, /2 Story slides/);
});
test('approval page escapes text and only pending drafts can change', () => {
  const r = L.buildDraft(art, page, { ok: true, data: JSON.parse(JSON.stringify(draftAnswer)) }, IS, 'tok1');
  r.title = '<b>Roast</b>';
  const html = L.approvalPage(r, IS);
  assert.match(html, /&lt;b&gt;Roast&lt;\/b&gt;/);
  assert.match(html, /name="action" value="approve"/);
  assert.match(L.approvalPage(null, IS), /Draft not found/);
  const yes = L.decide(r, { token: 'tok1', action: 'approve' }, IS);
  assert.deepEqual([yes.change, yes.status], [true, 'approved']);
  assert.match(yes.html, /published within 30 minutes/);
  assert.equal(L.decide(Object.assign({}, r, { status: 'approved' }), { action: 'reject' }, IS).change, false);
  assert.equal(L.decide(r, { action: 'delete' }, IS).change, false);
});
test('stories are expanded per post and partial failures are reported', () => {
  const r = L.buildDraft(art, page, { ok: true, data: JSON.parse(JSON.stringify(draftAnswer)) }, IS, 'tok1');
  const slides = L.storyItems([{ post: { id: 'ig1' }, draft: r }]);
  assert.deepEqual(slides.map((x) => x.slide), [1, 2, 3]);
  const all = L.publishedRows(slides, [{ token: 'tok1', id: 's1' }, { token: 'tok1', id: 's2' }, { token: 'tok1', id: 's3' }], IS);
  assert.deepEqual([all[0].status, all[0].story_ids], ['published', 's1 s2 s3']);
  const part = L.publishedRows(slides, [{ token: 'tok1', id: 's1' }], IS);
  assert.equal(part[0].status, 'story_failed');
  assert.match(part[0].reason, /2 of 3/);
});

// Every schema must use additionalProperties: false on objects (required by structured outputs).
test('schemas follow structured-output rules', () => {
  const walk = (s, path) => {
    if (s.type === 'object' || (Array.isArray(s.type) && s.type.includes('object'))) {
      assert.equal(s.additionalProperties, false, path);
      assert.deepEqual(Object.keys(s.properties).sort(), s.required.slice().sort(), path);
      Object.entries(s.properties).forEach(([k, v]) => walk(v, path + '.' + k));
    }
    if (s.items) walk(s.items, path + '[]');
    assert.ok(!('nullable' in s), path);
  };
  walk(L.postSchema(), 'answer');
});

test('the workflow file is wired correctly, switched off and holds no saved credential', () => {
  const wf = require('./workflow.json');
  const names = new Set(wf.nodes.map((n) => n.name));
  assert.equal(names.size, wf.nodes.length, 'step names are unique');
  assert.equal(wf.active, false);
  for (const [from, outputs] of Object.entries(wf.connections)) {
    assert.ok(names.has(from), 'unknown step ' + from);
    for (const target of outputs.main.flat()) assert.ok(names.has(target.node), 'unknown step ' + target.node);
  }
  for (const n of wf.nodes) for (const c of Object.values(n.credentials || {})) assert.equal(c.id, null, n.name + ' carries a saved credential');
});

console.log('\n' + passed + ' tests passed');
