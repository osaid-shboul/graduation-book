// Bundles the book reader into one classic script, so a downloaded copy can run from a single file
// (browsers do not load separate module files from file://). Run after changing anything in public/book*.js.
import {build} from "esbuild";
await build({
  entryPoints:["public/book.js"],bundle:true,format:"iife",minify:true,target:"es2020",
  outfile:"public/archive-viewer.js",legalComments:"none",logLevel:"warning"
});
console.log("archive-viewer.js ready");
