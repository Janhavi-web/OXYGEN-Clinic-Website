const { routeApiRequest } = require('../../lib/apiRouter');

exports.handler = async (event) => {
  const rawPath = event.path || '';
  const cleanPath = rawPath.replace(/^\/\.netlify\/functions\/api/, '') || '/';
  const pathname = cleanPath.startsWith('/api') ? cleanPath : `/api${cleanPath}`;

  if (pathname === '/api/events') {
    return { statusCode: 204, body: '' };
  }

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ error: 'Invalid JSON' }),
      };
    }
  }

  const result = await routeApiRequest({
    method: event.httpMethod,
    pathname,
    query: event.queryStringParameters || {},
    body,
  });

  return {
    statusCode: result.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(result.data),
  };
};
