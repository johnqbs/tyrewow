// Automatic emails and texts (A15 "Email and text templates"). The board shows the wording of
// "Order dispatched"; the others follow the same pattern. Placeholders use A15's detail names.
// "Low stock in a size" is off, as on the board.
export const TEMPLATES = [
  { id: 'order-confirmed', name: 'Order confirmed', to: 'Customer', channel: 'Email', when: 'When an order is paid. Includes the "Ready from" date', on: true,
    subject: 'Your Tyrewow order {order_no} is confirmed', text: 'Hi {customer_name}, thank you for your order {order_no}. Your tyres are ready from {ready_from}. {delivery_line}' },
  { id: 'order-dispatched', name: 'Order dispatched', to: 'Customer, installer shop', channel: 'Email + text', when: 'When the order leaves', on: true,
    subject: 'Your Tyrewow order {order_no} is on its way', text: 'Hi {customer_name}, your tyres are on their way to {shop_name}. Track it: {tracking_link}' },
  { id: 'delivered-to-shop', name: 'Delivered to shop', to: 'Customer', channel: 'Email', when: 'When the shop receives it', on: true,
    subject: 'Your tyres have arrived at {shop_name}', text: 'Hi {customer_name}, your tyres for order {order_no} have arrived at {shop_name}, {shop_address}. The shop will contact you to book a fitting.' },
  { id: 'fitted', name: 'Fitted', to: 'Customer', channel: 'Email', when: 'When the shop marks it fitted', on: true,
    subject: 'Your tyres are fitted', text: 'Hi {customer_name}, {shop_name} has fitted your tyres from order {order_no}. Thank you for choosing Tyrewow.' },
  { id: 'trade-received', name: 'Trade application received', to: 'Applicant', channel: 'Email', when: 'On submit', on: true,
    subject: 'We have received your trade application', text: 'Hi {contact_name}, we have your application for {business_name}. A member of our team will review it and reply within [1 to 2 working days]. Until then you can browse tyres at retail prices.' },
  { id: 'trade-approved', name: 'Trade account approved', to: 'Applicant', channel: 'Email', when: 'On approval', on: true,
    subject: 'Your Tyrewow trade account is approved', text: 'Hi {contact_name}, {business_name} now has a Tyrewow trade account ({roles}). Sign in to see trade prices and Deals.' },
  { id: 'claim-update', name: 'Claim update', to: 'Customer', channel: 'Email', when: 'On any status change', on: true,
    subject: 'Update on your claim for order {order_no}', text: 'Hi {customer_name}, your claim for order {order_no} is now: {claim_status}.' },
  { id: 'low-stock', name: 'Low stock in a size', to: 'Owner, Operations', channel: 'Email', when: 'Daily if under the limit', on: false,
    subject: 'Sizes running low', text: '{sizes}' },
  { id: 'set-aside', name: 'Tyres sold, please set aside', to: 'Provider', channel: 'Text + email', when: 'When an order includes their tyre. No customer details', on: true,
    subject: '{count} sold, please set aside', text: 'Tyrewow: {tyres} sold. Please set aside by {deadline}. We collect on {collection_day}.' },
  { id: 'not-set-aside', name: 'Not set aside in time', to: 'Owner, Operations', channel: 'Email', when: "After the provider's 4 work hours", on: true,
    subject: 'Not set aside yet: order {order_no}', text: '{provider_name} has not confirmed {serial}. The set-aside window ended at {deadline}.' },
  { id: 'stock-check', name: 'Stock check due', to: 'Provider', channel: 'Text + email', when: 'Every 14 days, again when late', on: true,
    subject: 'Please confirm your Tyrewow stock', text: 'Tyrewow: please confirm the tyres you keep for us by {due}. Tyres not confirmed are hidden from the shop until you do.' },
  { id: 'collection-booked', name: 'Collection booked', to: 'Provider', channel: 'Email', when: 'When the run is planned', on: true,
    subject: 'Collection on {collection_day}', text: 'We collect {count} from {provider_name} on {collection_day}.' },
  { id: 'statement', name: 'Statement approved, payout paid', to: 'Provider', channel: 'Email', when: 'On approval and when marked paid', on: true,
    subject: 'Your {month} statement is {status}', text: 'Hi {provider_name}, your statement for {month} is {status}. {reference_line}' },
  // Added 21 Dec 2026 at the client's request ("consider all email alerts done"): the rest of the automatic
  // messages the workflow sends. Wording in the same style; [bracketed] values are placeholders to confirm.
  { id: 'order-delivered', name: 'Delivered to your address', to: 'Customer', channel: 'Email + text', when: 'When the courier delivers to the customer', on: true, added: true,
    subject: 'Your Tyrewow order {order_no} is delivered', text: 'Hi {customer_name}, your tyres for order {order_no} have been delivered to {address}. Any problem with a tyre? Report it from My orders.' },
  { id: 'claim-received', name: 'Problem reported', to: 'Customer', channel: 'Email', when: 'When a customer reports a problem with a tyre', on: true, added: true,
    subject: 'We have your report for order {order_no}', text: 'Hi {customer_name}, thank you for telling us about {tyre}. Your claim {claim_no} is with our team and we will reply within [1 to 2 working days].' },
  { id: 'fitting-job', name: 'New fitting job', to: 'Installer shop', channel: 'Email + text', when: 'When a customer picks the shop for fitting. Includes the arrival date', on: true, added: true,
    subject: 'New fitting job: order {order_no}', text: 'Tyrewow: {customer_name} has chosen {shop_name} to fit {count} from order {order_no}. The tyres arrive from {ready_from}. The customer will contact you to book a time.' },
  { id: 'trade-order-placed', name: 'Trade order placed', to: 'Trade buyer', channel: 'Email', when: 'When a trade order is paid. Includes the Ready from date and the tax invoice', on: true, added: true,
    subject: 'Trade order {order_no} is confirmed', text: 'Hi {contact_name}, thank you for order {order_no} from {business_name}. Your {count} are ready from {ready_from}. The tax invoice is in your orders.' },
  { id: 'trade-application-new', name: 'New trade application', to: 'Owner, Operations', channel: 'Email', when: 'When a business applies for a trade account', on: true, added: true,
    subject: 'New trade application: {business_name}', text: '{business_name} applied for a trade account as {roles}. Review it in Trade accounts.' },
  { id: 'tyre-not-found', name: 'Tyre not found at a provider', to: 'Owner, Operations', channel: 'Email', when: 'When a provider reports they cannot find a sold tyre', on: true, added: true,
    subject: 'Tyre not found: {serial} for order {order_no}', text: '{provider_name} cannot find {serial} for order {order_no}. Offer the customer the next best match or refund the tyre from Today.' },
  { id: 'stock-check-overdue', name: 'Stock check overdue', to: 'Owner, Operations', channel: 'Email', when: 'When a provider misses a stock check. Their tyres leave the shop until they confirm', on: true, added: true,
    subject: 'Stock check overdue: {provider_name}', text: '{provider_name} has not confirmed their stock since {due}. {count} are hidden from the shop until they do.' },
  { id: 'reinspection-due', name: 'Due for re-inspection', to: 'Owner, Operations', channel: 'Email', when: 'Daily, when tyres listed at a provider reach the re-inspection age', on: true, added: true,
    subject: '{count} due for re-inspection at {provider_name}', text: '{count} at {provider_name} have been listed for more than {days} days. Add them to a run from Today so the driver re-checks and re-photographs them.' },
  { id: 'claim-new', name: 'New claim', to: 'Owner, Support', channel: 'Email', when: 'When a customer reports a problem with a tyre', on: true, added: true,
    subject: 'New claim {claim_no} on order {order_no}', text: '{customer_name} reported "{problem}" for {serial} on order {order_no}. Decide it in Returns.' },
  { id: 'sign-in-code', name: 'Sign-in code', to: 'Staff', channel: 'Text', when: 'When someone with two-step sign-in signs in. Cannot be switched off', on: true, locked: true, added: true,
    subject: 'Your Tyrewow sign-in code', text: 'Tyrewow: your sign-in code is {code}. It works for 10 minutes. Never share it.' }
];

export function fill(text, vals) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vals[k] != null ? String(vals[k]) : m));
}
/**
 * A simulated message from a template, ready for store.write()'s messages list. It keeps the details it was
 * filled with (vals) and what it is about (ref: order, claim, provider...), so the Outbox can show the designed
 * email. opts.channel sends it on one channel only (a sign-in code goes by text, or by email with no mobile).
 * A template that is switched off sends nothing, except a locked one (the sign-in code).
 */
export function message(state, id, to, vals, opts = {}) {
  const list = state.templates || TEMPLATES;
  const t = list.find((x) => x.id === id) || (opts.force || id === 'sign-in-code' ? TEMPLATES.find((x) => x.id === id) : null);
  if (!t || (t.on === false && !t.locked)) return null;
  const m = { template: id, to, channel: opts.channel || t.channel, subject: fill(t.subject, vals), text: fill(t.text, vals), vals: Object.assign({}, vals) };
  if (opts.ref) m.ref = opts.ref;
  if (opts.mobile && /text/i.test(m.channel)) m.mobile = opts.mobile; // where the text goes, when it is not the "to" address
  return m;
}
