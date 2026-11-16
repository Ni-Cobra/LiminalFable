// Lets Node resolve the bare specifier 'three' to the vendored build, as the import map does in
// the browser.  Use:  node --import ./test/lib/three-loader.mjs <script>
import { register } from 'node:module';
register('./three-hooks.mjs', import.meta.url);
