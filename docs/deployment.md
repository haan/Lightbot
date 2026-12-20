# Deploy Lightbot on the web

After [installing the dependencies](../README.md#build-from-source), run
`npm run build:web` and serve the contents of `dist-web/` over HTTP(S).
Include hidden files such as [`.htaccess`](../public/.htaccess) on Apache.

## Enable teacher feedback

The website works without a feedback form. To show **Share feedback** on
the welcome screen, configure a public Form.taxi endpoint before building.

1. [Create a form connection](https://docs.form.taxi/en/form-setup), enable
   email notifications, and verify the recipient. Use **Submissions** to
   review messages and spam.
2. In [Spam Shield](https://docs.form.taxi/en/spam-protection), enable the
   spam filter and the `_gotcha` honeypot. Allow each hostname serving the
   site, including `lightbot.lu` and `www.lightbot.lu` for the main site.
3. Review the [privacy settings](https://docs.form.taxi/en/privacy), set
   submission retention to 30 days, and mention Form.taxi in the site's
   privacy notice. Account for IP addresses and browser details as well as
   the message and optional reply address.
4. Set `VITE_FEEDBACK_URL` in the build environment or in the Git-ignored
   `.env.web.local` file at the repository root. Replace `YOUR_FORM_CODE`
   with the code from the Form.taxi panel.

   ```dotenv
   VITE_FEEDBACK_URL=https://form.taxi/s/YOUR_FORM_CODE
   ```

   Vite embeds this URL in the public JavaScript. Never put an API key here.
5. Rebuild with `npm run build:web` and deploy `dist-web/` after any change
   to the endpoint. An absent or invalid endpoint hides the link.

Use `npm run dev:web` to preview the form. Without a valid endpoint, sending
is disabled. With one, the form sends real submissions to Form.taxi, which
may filter local hostnames as spam. The [form](../src/web/) keeps the message
on screen after an error, clears it on success or close, and saves no drafts
on the device. Both `npm run dev` and the offline build omit the form.

## Cache and update music

Lightbot waits until the player enables sound to download the current track.
Keep earlier tracks available across deployments so a game left open can still
load them. This includes `menu.mp3` and `game.mp3` when upgrading from a release
that used unversioned filenames.

On Apache, the included `.htaccess` sets a one-year cache lifetime for
versioned tracks when `mod_headers` is enabled and `AllowOverride FileInfo`
is permitted. On other servers, apply the following header only to filenames
matching `^(menu|game)\.[0-9a-f]{12}\.mp3$` in `media/audio/`.

```http
Cache-Control: public, max-age=31536000, immutable
```

When replacing a track in [`public/media/audio/`](../public/media/audio/),
use the first 12 lowercase hexadecimal characters of its SHA-256 hash in
the filename, for example `menu.c547c34c9371.mp3`. Update the URL in the
[media module](../src/lightbot/lightbot.view.canvas.ui.media.js), then run
`node --test tests/media.test.mjs` to verify the filenames before rebuilding.
