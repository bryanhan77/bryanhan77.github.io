// Sends the Mail window's form through Web3Forms, which emails it to the address the access key belongs to.

document.querySelectorAll<HTMLFormElement>('[data-mail]').forEach((form) => {
  const key = form.dataset.key;
  const status = form.querySelector<HTMLElement>('[data-mail-status]')!;
  const send = form.querySelector<HTMLButtonElement>('.mail-send')!;
  const emailInput = form.querySelector<HTMLInputElement>('input[name="email"]')!;
  if (!key) return;

  const say = (text: string, kind: 'ok' | 'error' | '' = '') => {
    status.textContent = text;
    status.dataset.kind = kind;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    if (data.get('botcheck')) return;

    const field = (n: string) => String(data.get(n) ?? '').trim();
    const name = field('name');
    const email = field('email');
    const subject = field('subject');
    const message = field('message');
    if (!name || !message || !email || !emailInput.validity.valid) {
      say('Add your name, a valid email and a message.', 'error');
      return;
    }

    send.disabled = true;
    say('Sending…');
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: key,
          from_name: 'bryanhan.io',
          subject: subject ? `Site message: ${subject}` : `Site message from ${name}`,
          name,
          email,
          message,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || `HTTP ${res.status}`);
      form.reset();
      say('Sent. Thanks for reaching out!', 'ok');
    } catch {
      say('Couldn’t send. Please try again in a bit.', 'error');
    } finally {
      send.disabled = false;
    }
  });
});
