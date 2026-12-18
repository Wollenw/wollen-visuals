# WOLLEN VISUALS

```
npm install
npm start            # http://localhost:3000  (dashboard: /admin)
```

- First run prints a generated admin password. Or set `ADMIN_PASSWORD` (and `PORT`) before starting.
- Projects live in `PROJECTS/<AUTOMOTIVE | PRODUCT VISUALIZATION | EXPERIMENTAL CGI | COMMERCIAL WORK>/<project>/` (images + `project.json`). Back up by copying `PROJECTS/`.
- Drafts and their images are only served to a signed-in admin. Placeholder art shows on the homepage until the first project is published.
- Serve behind HTTPS in production (add `Secure` to the session cookie in `server.js`).
