const three = new URL('../../vendor/three.module.min.js', import.meta.url).href;
export async function resolve(spec, ctx, next) {
  return spec === 'three' ? { url: three, shortCircuit: true } : next(spec, ctx);
}
