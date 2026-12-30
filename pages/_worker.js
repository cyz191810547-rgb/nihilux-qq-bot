// Public Pages endpoint. The private gateway performs all authentication.
export default {
  fetch(request, env) {
    return env.QQ_PROBE.fetch(request);
  },
};
