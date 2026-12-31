const { routeApiRequest } = require('../lib/apiRouter');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const forwardedPath = url.searchParams.get('__path');
  let pathname = url.pathname;

  if (forwardedPath !== null) {
    const clean = forwardedPath.replace(/^\/+/, '');
    pathname = `/api/${clean}`;
  } else if (!pathname.startsWith('/api')) {
    pathname = `/api${pathname}`;
  }

  if (pathname === '/api/events') {
    res.statusCode = 204;
    return res.end();
  }

  const query = Object.fromEntries(url.searchParams.entries());
  delete query.__path;
  if (req.query) {
    for (const [key, val] of Object.entries(req.query)) {
      if (key !== '__path') query[key] = val;
    }
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = body ? JSON.parse(body) : {};
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ error: 'Invalid JSON' }));
    }
  }

  const result = await routeApiRequest({
    method: req.method,
    pathname,
    query,
    body: body || {},
  });

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.end(JSON.stringify(result.data));
};
