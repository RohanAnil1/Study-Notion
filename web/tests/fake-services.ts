/**
 * Stands in for YouTube, Gemini and Groq during browser tests, so tests cost nothing and always get the same replies.
 * The app never imports this file. It is reached only through the addresses in tests/browser.env.
 */
import { createServer, type IncomingMessage } from 'node:http';

const VIDEOS = [
  { id: 'FblABqaKz_U', title: 'How to measure EXECUTION TIME in Python ⌚', duration: 'PT3M' },
  { id: '89cGQjB5R4M', title: 'Functions in Python are easy 📞', duration: 'PT10M38S' },
  { id: '7IoQ5BGkTJo', title: 'Learn Python VARIABLES in 10 minutes! ❎', duration: 'PT10M15S' },
  { id: 'unreadable1', title: 'A talk Gemini cannot open', duration: 'PT2M', list: 'PLunread' },
  { id: 'privateVid1', title: 'Private video', duration: 'PT1M', privacy: 'private' },
];

// A course as long as they come, with one very long title and one lecture of unknown length
const LONG = Array.from({ length: 300 }, (_, i) => ({
  id: `longcourse${String(i).padStart(3, '0')}`, list: 'PLlong', privacy: undefined,
  title: i === 4 ? 'Lecture 5: ' + 'a very long title that keeps going '.repeat(5) : `Lecture ${i + 1}: part ${i + 1} of a long course`,
  duration: i === 7 ? 'P0D' : `PT${3 + ((i * 7) % 50)}M${i % 60}S`,
}));

const WORDS = [
  [0, 'Hey everybody. In this video I am going to explain functions.'],
  [21, 'A function is a block of reusable code. To run a function, type its name and a set of parentheses.'],
  [45, 'We use the def keyword to define a function. Let us make one that sings happy birthday.'],
  [80, 'You can send data to a function between the parentheses. That data is called an argument.'],
  [120, 'Inside the function you need a matching parameter for each argument. The order matters.'],
  [170, 'The return statement ends a function and sends a result back to the caller.'],
] as const;
const stamp = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const TOPICS = {
  summary: 'A function is a reusable block of code. You define it with def, pass data in as arguments, and send a result back with return.',
  topics: [
    {
      name: 'Defining functions', at: '0:45',
      questions: [
        { prompt: 'Which keyword defines a function in Python?', options: ['def', 'func', 'function', 'lambda'], answer: 0, explanation: 'Functions start with the def keyword.', at: '0:45' },
        { prompt: 'How do you run a function?', options: ['Write run first', 'Type its name and parentheses', 'Import it twice', 'Use def again'], answer: 1, explanation: 'Its name followed by parentheses calls it.', at: '0:21' },
      ],
      cards: [{ front: 'What is a function?', back: 'A block of reusable code', at: '0:21' }],
    },
    {
      name: 'Arguments and return', at: '1:20',
      questions: [
        { prompt: 'What does return do?', options: ['Repeats the function', 'Deletes the function', 'Sends a result back', 'Prints a value'], answer: 2, explanation: 'return ends the function and sends a result to the caller.', at: '2:50' },
        { prompt: 'What must match each argument?', options: ['A loop', 'A class', 'A module', 'A parameter'], answer: 3, explanation: 'Each argument needs a matching parameter.', at: '2:00' },
      ],
      cards: [{ front: 'What is an argument?', back: 'Data sent to a function between its parentheses', at: '1:20' }, { front: 'What does return do?', back: 'Ends the function and sends a result back', at: '2:50' }],
    },
  ],
};

async function read(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

createServer(async (request, response) => {
  const url = new URL(request.url!, 'http://localhost');
  const send = (body: unknown, status = 200) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  };
  const body = (await read(request)).toString('latin1');

  // Listing models is how the app checks a key
  if (url.pathname.endsWith('/models')) {
    const key = `${request.headers.authorization ?? ''}${request.headers['x-goog-api-key'] ?? ''}`;
    return key.includes('wrong') ? send({ error: { message: 'Invalid API Key', code: 401, status: 'UNAUTHENTICATED' } }, 401) : send({ object: 'list', data: [], models: [] });
  }

  if (url.pathname.startsWith('/youtube/v3/')) {
    const what = url.pathname.split('/').at(-1);
    if ((url.searchParams.get('id') ?? url.searchParams.get('playlistId') ?? '').startsWith('PLmissing')) return send({ items: [] });
    if (what === 'playlists' && url.searchParams.get('id')?.startsWith('PLgone')) return send({ items: [] });
    if (what === 'playlists') return send({ items: [{ snippet: { title: 'Python basics 🐍', description: 'Three short lectures' } }] });
    const only = url.searchParams.get('playlistId')?.startsWith('PLunread') ? 'PLunread' : undefined;
    if (what === 'playlistItems' && url.searchParams.get('playlistId')?.startsWith('PLlong')) {
      const from = Number(url.searchParams.get('pageToken') ?? 0);
      return send({ nextPageToken: from + 50 < LONG.length ? String(from + 50) : undefined, items: LONG.slice(from, from + 50).map((v) => ({ contentDetails: { videoId: v.id } })) });
    }
    if (what === 'playlistItems') return send({ items: VIDEOS.filter((v) => v.list === only).map((v) => ({ contentDetails: { videoId: v.id } })) });
    const ids = url.searchParams.get('id')!.split(',');
    return send({
      items: [...VIDEOS, ...LONG].filter((v) => ids.includes(v.id)).map((v) => ({
        id: v.id, snippet: { title: v.title, description: '' }, contentDetails: { duration: v.duration }, status: { privacyStatus: v.privacy ?? 'public', embeddable: true },
      })),
    });
  }

  if (url.pathname.endsWith('/interactions')) {
    if (body.includes('unreadable1')) return send({ error: { code: 403, message: 'The caller does not have permission', status: 'PERMISSION_DENIED' } }, 403);
    const text = JSON.stringify({ segments: WORDS.map(([at, words]) => ({ at: stamp(at), text: words })) });
    return send({
      id: 'fake', object: 'interaction', status: 'completed', model: 'fake', created: new Date().toISOString(), updated: new Date().toISOString(),
      steps: [{ type: 'model_output', content: [{ type: 'text', text }] }], outputs: [{ type: 'text', text }], output_text: text,
      usage: { total_input_tokens: 100, total_output_tokens: 100, total_tokens: 200 },
    });
  }

  if (url.pathname.endsWith('/audio/transcriptions')) return send({ text: 'It sends a result back to the caller.' });

  if (url.pathname.endsWith('/chat/completions')) {
    const asked = JSON.parse(Buffer.from(body, 'latin1').toString('utf8'));
    const question = String(asked.messages.at(-1).content);
    if (question.includes('LIMIT')) return send({ error: { message: 'Rate limit reached', type: 'tokens', code: 'rate_limit_exceeded' } }, 429);
    const choice = (extra: object) => ({ id: 'fake', object: 'chat.completion', created: 1, model: asked.model, choices: [{ index: 0, finish_reason: 'stop', ...extra }] });
    if (asked.stream) {
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      // One real citation, one that points at nothing, and one attempt at a link
      const answer = 'You define a function with `def` [0:45].\n\nThen you **call** it by name [0:2' + '1] and it can `return` a value [2:50]. Not said here [9:59]. See [this](https://evil.example).';
      for (const piece of answer.match(/[\s\S]{1,7}/g)!) {
        response.write(`data: ${JSON.stringify({ ...choice({ delta: { content: piece }, finish_reason: null }), object: 'chat.completion.chunk' })}\n\n`);
        await new Promise((r) => setTimeout(r, 8));
      }
      response.write(`data: ${JSON.stringify({ ...choice({ delta: {} }), object: 'chat.completion.chunk' })}\n\n`);
      return response.end('data: [DONE]\n\n');
    }
    const name = asked.response_format?.json_schema?.name;
    const content = name === 'grade' ? { verdict: 'right', feedback: 'Yes. return sends a result back to the caller.' } : TOPICS;
    return send(choice({ message: { role: 'assistant', content: JSON.stringify(content) } }));
  }
  if (url.pathname === '/') return send({ ok: true });
  send({ error: `Nothing here: ${url.pathname}` }, 404);
}).listen(4010, () => console.log('Fake YouTube, Gemini and Groq on http://localhost:4010'));
