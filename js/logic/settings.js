// Settings and templates (A15): business details, payments, delivery and the automatic emails and texts.
// Edits are a draft until "Save changes"; saving writes one Audit log entry per change. Templates are used by
// every simulated message in the Outbox (data/templates.js message()), so a reworded or switched-off template
// takes effect at once. Business details print on the tax invoice.
import { fill } from '../data/templates.js';

export const SECTIONS = [
  ['business', 'Business details'], ['tax', 'Tax'], ['templates', 'Email and text templates'], ['payments', 'Payments'],
  ['delivery', 'Delivery and couriers'], ['content', 'Website content'], ['connections', 'Connections'], ['backup', 'Backup and export']
];

// Business details. The bracketed values are placeholders until the client supplies them.
export const BUSINESS_FIELDS = [
  ['tradingName', 'Trading name'], ['legalName', 'Legal name'], ['nzbn', 'NZBN'], ['gstNumber', 'GST number'],
  ['address', 'Business address'], ['email', 'Customer email'], ['phone', 'Customer phone']
];
export const BUSINESS_DEFAULTS = { tradingName: 'Tyrewow', legalName: '[legal name]', nzbn: '[NZBN]', gstNumber: '[GST number]', address: '[address]', email: '[email]', phone: '[phone]' };
export const business = (state) => Object.assign({}, BUSINESS_DEFAULTS, state.settings.business || {});

// "Insert a detail": the details each message can use. Order dispatched is copied from the board.
const ORDER = ['order_no', 'customer_name', 'shop_name', 'shop_address', 'ready_from', 'estimated_delivery', 'tracking_link'];
export const TEMPLATE_DETAILS = {
  'order-confirmed': ['order_no', 'customer_name', 'ready_from', 'delivery_line', 'shop_name', 'shop_address'],
  'order-dispatched': ORDER, 'delivered-to-shop': ORDER, fitted: ORDER,
  'trade-received': ['contact_name', 'business_name'], 'trade-approved': ['contact_name', 'business_name', 'roles'],
  'claim-update': ['customer_name', 'order_no', 'claim_status'], 'low-stock': ['sizes'],
  'set-aside': ['count', 'tyres', 'deadline', 'collection_day'], 'not-set-aside': ['order_no', 'provider_name', 'serial', 'deadline'],
  'stock-check': ['due', 'provider_name'], 'collection-booked': ['count', 'provider_name', 'collection_day'],
  statement: ['provider_name', 'month', 'status', 'reference_line'],
  'order-delivered': ['order_no', 'customer_name', 'address'], 'claim-received': ['customer_name', 'order_no', 'claim_no', 'tyre'],
  'fitting-job': ['order_no', 'customer_name', 'shop_name', 'count', 'ready_from'], 'trade-order-placed': ['contact_name', 'business_name', 'order_no', 'count', 'ready_from'],
  'trade-application-new': ['business_name', 'roles'], 'tyre-not-found': ['provider_name', 'serial', 'order_no'],
  'stock-check-overdue': ['provider_name', 'due', 'count'], 'reinspection-due': ['provider_name', 'count', 'days'],
  'claim-new': ['customer_name', 'order_no', 'claim_no', 'serial', 'problem'], 'sign-in-code': ['code', 'staff_name']
};
// Sample values for "Send me a test".
export const SAMPLE_VALUES = {
  order_no: 'TW-10482', customer_name: 'Sam', shop_name: 'Mt Albert Tyre & Auto', shop_address: '1 Example Road, Mt Albert, Auckland',
  ready_from: 'Thu 13 Nov', estimated_delivery: 'Fri 14 Nov', tracking_link: '[tracking link]', delivery_line: 'We deliver them to Mt Albert Tyre & Auto.',
  contact_name: 'Alex', business_name: 'Mt Roskill Tyres', roles: 'Buyer, Installer', claim_status: 'Being reviewed', sizes: '205/55R16: 2 left',
  count: '2 tyres', tyres: 'TW-000842, TW-000843', deadline: '2:30 pm today', collection_day: 'Thursday', provider_name: 'Mt Roskill Tyres',
  serial: 'TW-000842', due: 'Fri 14 Nov', month: 'October', status: 'approved', reference_line: 'Payment reference SET-2026-10.',
  address: '12 Example Street, Ponsonby, Auckland 1011', claim_no: 'CL-10312', tyre: 'Continental EcoContact 6 195/65R15 (TW-000810)', days: '90',
  problem: 'Vibration or wobble', code: '482913', staff_name: 'Tama'
};

export function settingsDraft(state) {
  return {
    business: business(state),
    afterpay: state.settings.afterpay !== false, privateDelivery: state.settings.privateDelivery !== false,
    templates: Object.fromEntries((state.templates || []).map((t) => [t.id, { on: t.on !== false, subject: t.subject, text: t.text }]))
  };
}

/** Errors in one template draft: empty subject or message, or a detail this message cannot fill. */
export function templateErrors(id, t) {
  const e = {};
  const allowed = TEMPLATE_DETAILS[id] || [];
  const bad = (s) => (String(s).match(/\{(\w+)\}/g) || []).map((x) => x.slice(1, -1)).filter((k) => !allowed.includes(k));
  if (!String(t.subject).trim()) e.subject = 'Enter a subject.';
  else if (bad(t.subject).length) e.subject = `{${bad(t.subject)[0]}} is not a detail this message can use.`;
  if (!String(t.text).trim()) e.text = 'Enter the message.';
  else if (bad(t.text).length) e.text = `{${bad(t.text)[0]}} is not a detail this message can use.`;
  else if (/\{[^}]*$|^[^{]*\}/.test(t.text)) e.text = 'A detail is missing a { or }.';
  return e;
}
export function settingsErrors(draft) {
  const out = {};
  Object.entries(draft.templates).forEach(([id, t]) => { const e = templateErrors(id, t); if (Object.keys(e).length) out[id] = e; });
  if (!String(draft.business.tradingName).trim()) out.business = { tradingName: 'Enter the trading name.' };
  return out;
}

/** Plain-language changes between the saved settings and the draft: [{ key, what, detail }]. */
export function settingsDiff(state, draft) {
  const out = [];
  const b = business(state);
  BUSINESS_FIELDS.forEach(([k, label]) => { const v = String(draft.business[k]).trim(); if (v !== b[k]) out.push({ key: 'business.' + k, what: `Changed ${label.charAt(0).toLowerCase() + label.slice(1)}`, detail: `${b[k]} → ${v}` }); });
  [['afterpay', 'Afterpay'], ['privateDelivery', 'Delivery to a private address']].forEach(([k, label]) => {
    if (draft[k] !== (state.settings[k] !== false)) out.push({ key: k, what: `Turned ${draft[k] ? 'on' : 'off'} ${label.charAt(0).toLowerCase() + label.slice(1)}`, detail: `${label}: ${draft[k] ? 'off → on' : 'on → off'}` });
  });
  (state.templates || []).forEach((t) => {
    const d = draft.templates[t.id];
    if (!d) return;
    if (d.on !== (t.on !== false)) out.push({ key: `tpl.${t.id}.on`, what: `Turned ${d.on ? 'on' : 'off'} a message`, detail: t.name });
    const parts = [d.subject !== t.subject && 'subject', d.text !== t.text && 'message'].filter(Boolean);
    if (parts.length) out.push({ key: `tpl.${t.id}.text`, what: `Reworded ${t.name}`, detail: `Changed the ${parts.join(' and ')}` });
  });
  return out;
}

/** "Save changes". Returns the changes, or null when the draft has errors. */
export function saveSettings(state, draft) {
  if (Object.keys(settingsErrors(draft)).length) return null;
  const changes = settingsDiff(state, draft);
  changes.forEach((c) => {
    if (c.key.startsWith('business.')) { state.settings.business = state.settings.business || {}; state.settings.business[c.key.slice(9)] = String(draft.business[c.key.slice(9)]).trim(); }
    else if (c.key.startsWith('tpl.')) {
      const [, id, part] = c.key.split('.');
      const t = state.templates.find((x) => x.id === id);
      if (part === 'on') t.on = draft.templates[id].on;
      else { t.subject = draft.templates[id].subject; t.text = draft.templates[id].text; }
    } else state.settings[c.key] = draft[c.key];
  });
  return changes;
}

/** "Send me a test": the draft wording with sample details, to the signed-in staff member. */
export function testMessage(template, draftT, to) {
  return { template: template.id, to, channel: template.channel, test: true, vals: Object.assign({}, SAMPLE_VALUES), subject: 'Test: ' + fill(draftT.subject, SAMPLE_VALUES), text: fill(draftT.text, SAMPLE_VALUES) };
}
