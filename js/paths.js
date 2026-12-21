// Root-relative links that work from any folder depth and from any static host.
export const ROOT = new URL('../', import.meta.url);
export const url = (path) => new URL(path, ROOT).href;
export const asset = (name) => url('assets/' + name);
