// On/off switch rows (T6 messages, A6 roles): a real button with role="switch", labelled by its title.
import { esc } from './dom.js';

export const switchBtn = (on, action, arg, label) => `<button type="button" class="sw" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-action="${esc(action)}" data-arg="${esc(arg)}"><span class="trk" aria-hidden="true"></span></button>`;
export const switchRow = (on, action, arg, title, sub = '') => `<div class="swrow">${switchBtn(on, action, arg, title)}<div class="sw-t"><strong>${esc(title)}</strong>${sub ? `<div class="sw-s">${esc(sub)}</div>` : ''}</div></div>`;
