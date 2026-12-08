const http = require('node:http');

const route = '/api/webhooks/vietqr';
const limit = 64 * 1024;
const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
  if (req.url !== route || req.method !== 'POST') {
    res.writeHead(404).end();
    return;
  }
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    res.writeHead(415).end();
    return;
  }
  try {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > limit) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const response = await fetch('http://127.0.0.1:5012' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.concat(chunks),
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    console.log(new Date().toISOString(), 'Webhook HTTP', response.status);
    res.writeHead(response.status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ success: response.ok }));
  } catch {
    res.writeHead(502).end();
  }
});
server.listen(15432, '127.0.0.1');
