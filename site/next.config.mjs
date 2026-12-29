/** Every page is static, so the site can be hosted anywhere. */
export default { output: "export", trailingSlash: true, turbopack: { root: import.meta.dirname } };
