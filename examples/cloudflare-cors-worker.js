/*
 * Proxy opcional para APIs OpenCode Go que não permitem chamadas diretas do navegador.
 * Cole este arquivo no editor do Cloudflare Workers. Não usa CLI, pacotes ou instalação.
 * Configure ALLOWED_ORIGIN quando a interface tiver uma origem fixa.
 */
const UPSTREAM = 'https://opencode.ai/zen/go/v1';
const ALLOWED_PATHS = new Set(['/v1/chat/completions', '/v1/messages', '/v1/responses', '/v1/models']);
const FORWARDED_HEADERS = ['authorization', 'content-type', 'x-api-key', 'anthropic-version', 'anthropic-dangerous-direct-browser-access'];

function corsHeaders(request, environment) {
    const configured = String(environment?.ALLOWED_ORIGIN || '*').trim();
    const origin = request.headers.get('Origin') || '';
    if (configured !== '*' && origin !== configured) return null;
    return {
        'Access-Control-Allow-Origin': configured === '*' ? '*' : configured,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': FORWARDED_HEADERS.join(', '),
        'Access-Control-Max-Age': '600',
        Vary: 'Origin'
    };
}

export default {
    async fetch(request, environment) {
        const cors = corsHeaders(request, environment);
        if (!cors) return new Response('Origem não autorizada.', { status: 403 });
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

        const url = new URL(request.url);
        const path = url.pathname.replace(/\/+$/, '');
        if (!ALLOWED_PATHS.has(path)) return new Response('Rota não permitida.', { status: 404, headers: cors });
        if (!['GET', 'POST'].includes(request.method) || request.method === 'GET' && path !== '/v1/models') return new Response('Método não permitido.', { status: 405, headers: cors });

        const headers = new Headers();
        FORWARDED_HEADERS.forEach(name => { const value = request.headers.get(name); if (value) headers.set(name, value); });
        if (!headers.has('authorization') && !headers.has('x-api-key')) return new Response('Credencial ausente.', { status: 401, headers: cors });

        try {
            const upstream = `${UPSTREAM}${path.slice(3)}${url.search}`;
            const response = await fetch(upstream, { method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body });
            const forwarded = new Headers(response.headers);
            Object.entries(cors).forEach(([name, value]) => forwarded.set(name, value));
            forwarded.delete('set-cookie');
            return new Response(response.body, { status: response.status, statusText: response.statusText, headers: forwarded });
        } catch {
            return new Response(JSON.stringify({ error: { message: 'Não foi possível acessar a API OpenCode Go.' } }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } });
        }
    }
};
