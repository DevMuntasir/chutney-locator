import app from '../worker/index.js';

export default {
  fetch(request) {
    const url = new URL(request.url);
    url.pathname = '/';
    return app.fetch(new Request(url, request), {
      GOOGLE_MAPS_KEY: process.env.GOOGLE_MAPS_KEY || '',
    });
  },
};
