// A small stand-in for Stripe, so the tests need no account and no internet.
// It copies the few answers this shop uses, and serves a payment page with a button for each outcome.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

type Session = Record<string, unknown> & { id: string; status: string; payment_status: string; success_url: string; cancel_url: string };

export async function startFakeStripe(port = 0) {
  const sessions = new Map<string, Session>();
  const refunds = new Map<string, string>(); // idempotency key → payment
  const state = { down: false };

  const pay = (id: string) => Object.assign(sessions.get(id)!, { status: 'complete', payment_status: 'paid', payment_intent: `pi_${id}` });

  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const form = new URLSearchParams(body);
    const url = new URL(request.url!, base);
    const [, area, , , id] = url.pathname.split('/');
    const json = (status: number, answer: unknown) => {
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    };

    if (state.down) return json(500, { error: { type: 'api_error', message: 'Down for the test' } });

    if (area === 'pay') {
      const session = sessions.get(url.pathname.slice('/pay/'.length))!;
      const action = url.searchParams.get('action');
      if (action === 'pay') {
        pay(session.id);
        return response.writeHead(303, { location: session.success_url }).end();
      }
      response.writeHead(200, { 'content-type': 'text/html' });
      return response.end(`<h1>Test payment page</h1>${action === 'decline' ? '<p role="alert">Your card was declined.</p>' : ''}
        <a href="?action=pay">Pay</a> <a href="?action=decline">Pay with a bad card</a> <a href="${session.cancel_url}">Back to the shop</a>`);
    }
    if (url.pathname === '/v1/refunds') {
      refunds.set(String(request.headers['idempotency-key']), form.get('payment_intent')!);
      return json(200, { id: 're_test', object: 'refund', status: 'succeeded' });
    }
    if (request.method === 'GET' && sessions.has(id!)) return json(200, sessions.get(id!));
    if (request.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      let total = 0;
      for (let line = 0; form.has(`line_items[${line}][quantity]`); line += 1) {
        total += Number(form.get(`line_items[${line}][quantity]`)) * Number(form.get(`line_items[${line}][price_data][unit_amount]`));
      }
      const session: Session = {
        id: `cs_test_${sessions.size + 1}_${Date.now()}`,
        object: 'checkout.session',
        status: 'open',
        payment_status: 'unpaid',
        payment_intent: null,
        amount_total: total,
        currency: form.get('line_items[0][price_data][currency]'),
        client_reference_id: form.get('client_reference_id'),
        expires_at: Number(form.get('expires_at')),
        success_url: form.get('success_url')!,
        cancel_url: form.get('cancel_url')!,
      };
      session.url = `${base}/pay/${session.id}`;
      sessions.set(session.id, session);
      return json(200, session);
    }
    return json(404, { error: { type: 'invalid_request_error', message: 'Not found' } });
  });
  await new Promise<void>((resolve) => server.listen(port, resolve));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  return { url: base, sessions, refunds, state, pay, stop: () => new Promise((resolve) => server.close(resolve)) };
}

// Started by itself for the shopping tests.
if (import.meta.main) {
  const { url } = await startFakeStripe(Number(process.env.PORT ?? 4242));
  console.log(`Stand-in for Stripe at ${url}`);
}
