// Container liveness: the process answers. /api/health also checks the database and the schema.
export const GET = () => new Response('ok', { headers: { 'cache-control': 'no-store' } });
