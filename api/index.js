import app from '../worker/index.js';

export default {
  fetch(request) {
    const url = new URL(request.url);
    url.pathname = '/';
    return app.fetch(new Request(url, request), process.env);
  },
};
