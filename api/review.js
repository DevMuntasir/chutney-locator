import app from '../worker/index.js';

export default {
  fetch(request) {
    return app.fetch(request, {
      GOOGLE_MAPS_KEY: process.env.GOOGLE_MAPS_KEY || '',
    });
  },
};
