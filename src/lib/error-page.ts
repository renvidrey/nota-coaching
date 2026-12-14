export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Nota Coachings — page indisponible</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#0A2540" />
    <style>
      :root { color-scheme: light; }
      body { font: 15px/1.6 "Plus Jakarta Sans", system-ui, -apple-system, sans-serif; background: #FBF9F4; color: #0A2540; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; }
      .logo { width: 152px; height: auto; margin: 0 auto 1.75rem; display: block; }
      .rule { width: 64px; height: 4px; border-radius: 999px; margin: 0 auto 1.5rem; background: linear-gradient(90deg, #FF6F3C 0 50%, #007F5F 50% 100%); }
      h1 { font-size: 1.35rem; line-height: 1.25; margin: 0 0 0.5rem; letter-spacing: -0.01em; }
      p { color: #5A6472; margin: 0 0 1.75rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.7rem 1.4rem; border-radius: 0.75rem; font: inherit; font-weight: 600; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #0A2540; color: #fff; }
      .primary:hover { background: #143A63; }
      .secondary { background: #fff; color: #0A2540; border-color: #E6E1D6; }
      .secondary:hover { background: #FFF0E9; border-color: #FF6F3C; }
    </style>
  </head>
  <body>
    <div class="card">
      <img class="logo" src="/brand/nota-logo-navy.png" alt="Nota Coachings" />
      <div class="rule" aria-hidden="true"></div>
      <h1>Cette page ne s'est pas chargée</h1>
      <p>Un souci technique est survenu de notre côté. Réessayez, ou revenez à l'accueil.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Réessayer</button>
        <a class="secondary" href="/">Retour à l'accueil</a>
      </div>
    </div>
  </body>
</html>`;
}
