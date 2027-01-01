// CommonJS entry for runtimes loading handlers via require().
exports.handler = async event => (await import('./index.mjs')).handler(event);
