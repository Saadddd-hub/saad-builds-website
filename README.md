# Saad Builds site

The portfolio page, the contact form, and a private leads page at `/admin`.
Runs on Cloudflare Workers with a D1 database.

## Put it live (Windows)

1. Install Node.js LTS from https://nodejs.org if you don't have it.
2. Create a free account at https://dash.cloudflare.com.
3. Right-click the zip, choose **Extract All**, and open the folder with `package.json` in it.
4. Click the address bar of that folder, type `cmd` and press Enter.
5. Run these one at a time. Wait for each to finish:

```
npm install
npx wrangler login
npm run db:create
npm run db:setup
npm run deploy
npm run password
```

- `npx wrangler login` opens your browser. Click **Allow**.
- `npm run db:create` makes the leads database and adds it to `wrangler.jsonc`.
- `npm run db:setup` asks to confirm. Type `y`.
- `npm run deploy` prints your live link, ending in `workers.dev`. The first time, it may ask you to choose a workers.dev name.
- `npm run password` asks for your admin password. Use a long one (16+ characters) that you don't use anywhere else. Nothing shows while you type, or only stars.

6. Open your live link, send a test message from the form, then open `your-link/admin` and log in.

## Add your own domain

Cloudflare dashboard > Workers & Pages > `saad-builds` > Settings > Domains & Routes > Add > Custom domain.
The domain must be on the same Cloudflare account.

## Good to know

- **Hot / Browsing:** "As soon as possible" and "Within a month" are Hot. "Just exploring" is Browsing. Change this in `STARTS` in `src/index.js`.
- **Change the password:** run `npm run password` again. This also logs out every device.
- **Update the page:** edit `public/index.html`, then run `npm run deploy`.
- **Delete a lead:** Cloudflare dashboard > D1 > `saad-builds-leads` > Console, then `DELETE FROM leads WHERE id = 1;`
- `/admin` shows the latest 500 leads. No page links to it, and it is hidden from search engines.
- Never put the password in a file or on GitHub.

## Test on your laptop

Do `npm run db:create` first. Make a file named `.dev.vars` with one line, `ADMIN_PASSWORD=anything`, then run `npm run dev`.
