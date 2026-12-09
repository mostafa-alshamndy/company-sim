من الصفر: محاكاة شركة (مقاولات + مطاعم). Web game; Pages serves index.html + bundle.js. Android wrapper via Capacitor in .github/workflows/android.yml.
Rebuild bundle: npm i && npx esbuild ui.js --bundle --outfile=bundle.js --minify --loader:.json=json
Prices: prices.json (each item has source+date or est).
Content: 7 contract types (villa → 12-floor tower) + site events (concrete delay, equipment breakdown, consultant rejection, subcontractor delay).
