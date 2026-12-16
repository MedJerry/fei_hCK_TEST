Freiheit - landing page + installable app (PWA)

index.html      landing page (Launch buttons trigger the install prompt)
pwa.js          install logic
app/            the Freiheit app
manifest.json, sw.js, icons

Deploy: https://app.netlify.com/drop -> drag this folder. Must be HTTPS (or localhost);
install prompt does not work from file://.
Then open the link in Chrome/Edge, press "Launch Now" -> native install dialog.
After it is live, restrict your YouTube API key to your Netlify address in Google Cloud Console.
