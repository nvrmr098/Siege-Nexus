#!/bin/sh
# Builds the game into the Android app's assets folder (fonts inlined, single JS bundle)
set -e
cd "$(dirname "$0")"
npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=../app/src/main/assets/game.js
node -e '
const fs=require("fs");
const f=(p)=>fs.readFileSync(p).toString("base64");
const css=`@font-face{font-family:"Russo One";font-weight:400;font-display:block;src:url(data:font/woff2;base64,${f("node_modules/@fontsource/russo-one/files/russo-one-latin-400-normal.woff2")}) format("woff2")}`+
[500,700,800].map(w=>`@font-face{font-family:"Exo 2";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${f(`node_modules/@fontsource/exo-2/files/exo-2-latin-${w}-normal.woff2`)}) format("woff2")}`).join("");
fs.writeFileSync("../app/src/main/assets/index.html", fs.readFileSync("index.html","utf8").replace("/*FONTS*/",css));
'
ls -la ../app/src/main/assets
