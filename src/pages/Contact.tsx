import { useMutation } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { api } from '../api/client';

export default function Contact() {
  const send = useMutation({ mutationFn: (message: Record<string, string>) => api('/messages', 'POST', message) });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const { name, email, message } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    send.mutate({ name: name!, email: email!, message: message! }, { onSuccess: () => form.reset() });
  };
  const label = 'text-[15px] font-semibold';

  return (
    <div className="wrap grid items-start gap-[clamp(28px,5vw,80px)] pt-9 pb-20 lg:grid-cols-2">
      <title>Contact | Mela</title>
      <div className="flex flex-col gap-6">
        <h1 className="title">How can we help?</h1>
        <address className="flex flex-col gap-1 text-lg not-italic">
          <span>Umejima station, Adachi-ku, Tokyo 121-0823</span>
          <a href="mailto:support@mela.com" className="textlink">
            support@mela.com
          </a>
          <span>(030) 4456-6745</span>
        </address>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-4.5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="name" className={label}>
            Your name
          </label>
          <input id="name" name="name" required maxLength={100} autoComplete="name" className="input" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className={label}>
            Email
          </label>
          <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" className="input" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="message" className={label}>
            Message
          </label>
          <textarea id="message" name="message" required maxLength={5000} rows={6} className="input h-auto py-3" />
        </div>
        <button type="submit" className="btn min-h-[56px]" disabled={send.isPending}>
          {send.isPending ? 'Sending…' : 'Send message'}
        </button>
        <p role="status" className={`font-semibold ${send.isError ? 'text-alert' : 'text-forest'}`}>
          {send.isSuccess && 'We have your message. Thank you.'}
          {send.isError && send.error.message}
        </p>
      </form>
    </div>
  );
}
