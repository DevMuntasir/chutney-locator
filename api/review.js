import app from '../worker/index.js';

export default {
  fetch(request) {
    return app.fetch(request, process.env);
  },
};
