// The site's contact form: a Google Form (responses stay private to the owner), the same way
// PickMySubjects does it. Entry ids come from the form's public page. issues: GitHub repo "owner/name".
// Used by the About page and by the travel pages' "leave a comment" box.
export const CONTACT = {
  formId: '1FAIpQLSe3cV6if2IeZnvlli1Uhzl6OECVQVdKoR5TdqePOyuV6tNDlg',
  entry: { topic: 'entry.383287165', message: 'entry.60749707', email: 'entry.1787078175' },
  topics: ['Something is wrong / 报错', 'Suggest a data source / 推荐数据来源', 'Data partnership or logo permission / 数据合作或标志授权', 'Other / 其他'],
  issues: 'settlemap/settlemap.github.io',
  liveHost: 'settlemap.github.io',
};
export const contactUrl = () => `https://docs.google.com/forms/d/e/${CONTACT.formId}/viewform`;
// prefix marks where a message came from ("[Travel · cairns] "); topic is used when the form has no topic choice.
export async function sendContact(form, prefix = '', topic = null) {
  const body = new URLSearchParams();
  const t = form.querySelector('[name=topic]:checked')?.value ?? topic;
  if (t != null) body.append(CONTACT.entry.topic, CONTACT.topics[+t]);
  body.append(CONTACT.entry.message, prefix + form.message.value.trim());
  if (form.email?.value.trim()) body.append(CONTACT.entry.email, form.email.value.trim());
  // Only the deployed site writes to the real form; local and preview runs just pretend.
  if (location.hostname !== CONTACT.liveHost) { console.info('[contact] not the live site: skipped', [...body]); return; }
  await fetch(`https://docs.google.com/forms/d/e/${CONTACT.formId}/formResponse`, { method: 'POST', mode: 'no-cors', keepalive: true, body });
}
