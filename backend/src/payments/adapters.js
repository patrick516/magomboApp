const axios = require("axios");

const httpClient = {
  get: (url, config) => axios.get(url, config).then((r) => r.data),
  post: (url, body, config) =>
    axios.post(url, body, config).then((r) => r.data),
};

const logger = {
  info: (msg, meta) => console.log("[alondapay]", msg, meta ?? ""),
  warn: (msg, meta) => console.warn("[alondapay]", msg, meta ?? ""),
  error: (msg, meta) => console.error("[alondapay]", msg, meta ?? ""),
};

module.exports = { httpClient, logger };
